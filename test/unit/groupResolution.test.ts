import { describe, expect, it } from 'vitest'
import { AiBots, NonHelpfulBots } from '../../src/const'
import { escapeRobotsPath, matchPathToRule, matchRobotsTxtRule, normalizeGroup, parseRobotsTxt, wildcardBlocksAllPaths } from '../../src/runtime/util'

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

describe('escapeRobotsPath', () => {
  it('leaves ASCII paths alone', () => {
    expect(escapeRobotsPath('/a/b?c=d&e=*$')).toBe('/a/b?c=d&e=*$')
    expect(escapeRobotsPath('')).toBe('')
  })
  it('percent-encodes non-ASCII characters as UTF-8', () => {
    expect(escapeRobotsPath('/中文')).toBe('/%E4%B8%AD%E6%96%87')
    expect(escapeRobotsPath('/café')).toBe('/caf%C3%A9')
    expect(escapeRobotsPath('/😀')).toBe('/%F0%9F%98%80')
  })
  it('upper-cases existing escapes', () => {
    expect(escapeRobotsPath('/%e4%b8%ad')).toBe('/%E4%B8%AD')
    expect(escapeRobotsPath('/a%2fb')).toBe('/a%2Fb')
  })
  it('handles raw and escaped characters together', () => {
    expect(escapeRobotsPath('/%e4%b8%ad文')).toBe('/%E4%B8%AD%E6%96%87')
  })
  it('keeps wildcards and the end anchor', () => {
    expect(escapeRobotsPath('/*/中文$')).toBe('/*/%E4%B8%AD%E6%96%87$')
  })
  it('leaves malformed escapes and lone surrogates as they are', () => {
    expect(escapeRobotsPath('/100%')).toBe('/100%')
    expect(escapeRobotsPath('/%zz中')).toBe('/%zz%E4%B8%AD')
    expect(() => escapeRobotsPath('/\uD800中')).not.toThrow()
    expect(escapeRobotsPath('/\uD800中')).toBe('/\uD800%E4%B8%AD')
  })
})

describe('matchPathToRule with non-ASCII paths', () => {
  it('matches a UTF-8 rule against an encoded path', () => {
    const rules = [
      { pattern: '/中文', allow: false },
    ]
    expect(matchPathToRule('/%E4%B8%AD%E6%96%87', rules)).toBe(rules[0])
    expect(matchPathToRule('/%e4%b8%ad%e6%96%87/page', rules)).toBe(rules[0])
    expect(matchPathToRule('/%E4%B8%AD', rules)).toBeNull()
  })
  it('matches an encoded rule against a UTF-8 path', () => {
    const rules = [
      { pattern: '/%e4%b8%ad%e6%96%87', allow: false },
    ]
    expect(matchPathToRule('/中文', rules)).toBe(rules[0])
  })
  it('anchors non-ASCII rules with $', () => {
    const rules = [
      { pattern: '/中文$', allow: false },
    ]
    expect(matchPathToRule('/%E4%B8%AD%E6%96%87', rules)).toBe(rules[0])
    expect(matchPathToRule('/%E4%B8%AD%E6%96%87/x', rules)).toBeNull()
  })
  it('compares rule lengths once encoded', () => {
    // `/blog/中文` is longer than `/blog/` in either form, so the allow wins
    const rules = [
      { pattern: '/blog/', allow: false },
      { pattern: '/blog/中文', allow: true },
    ]
    expect(matchPathToRule('/blog/%E4%B8%AD%E6%96%87', rules)).toBe(rules[1])
    // the same rule written two ways ties, and a tie goes to the allow rule
    const tie = [
      { pattern: '/中', allow: false },
      { pattern: '/%e4%b8%ad', allow: true },
    ]
    expect(matchPathToRule('/%E4%B8%AD', tie)).toBe(tie[1])
  })
  it('lets the allow rule win a tie whatever the order', () => {
    const allowFirst = [
      { pattern: '/a', allow: true },
      { pattern: '/a', allow: false },
    ]
    const allowLast = [
      { pattern: '/a', allow: false },
      { pattern: '/a', allow: true },
    ]
    expect(matchPathToRule('/a', allowFirst)?.allow).toBe(true)
    expect(matchPathToRule('/a', allowLast)?.allow).toBe(true)
  })
  it('compares the rules as written when escaping is off', () => {
    const rules = [
      { pattern: '/中文', allow: false },
    ]
    expect(matchPathToRule('/%E4%B8%AD%E6%96%87', rules, false)).toBeNull()
    expect(matchPathToRule('/中文', rules, false)).toBe(rules[0])
  })
  it('returns the rule as written, for debug output', () => {
    const rules = [
      { pattern: '/秘密', allow: false },
    ]
    expect(matchPathToRule('/%E7%A7%98%E5%AF%86', rules)?.pattern).toBe('/秘密')
  })
})

describe('matchRobotsTxtRule', () => {
  const BINGBOT = 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'
  const match = (txt: string, path: string, ua?: string, skipRootDisallow = false) =>
    matchRobotsTxtRule(parseRobotsTxt(txt).groups, path, ua, { skipRootDisallow })

  it('combines the * groups when no group names the agent', () => {
    const txt = 'User-agent: *\nDisallow: /a\n\nUser-agent: *\nAllow: /a/b'
    expect(match(txt, '/a/b')).toEqual({ allow: true, line: 'Allow: /a/b' })
    expect(match(txt, '/a/b', 'Mozilla/5.0 Safari/605.1.15')).toEqual({ allow: true, line: 'Allow: /a/b' })
    expect(match(txt, '/a/c')).toEqual({ allow: false, line: 'Disallow: /a' })
    expect(match(txt, '/x')).toBeNull()
  })
  it('combines the groups naming the agent', () => {
    const txt = 'User-agent: Bingbot\nDisallow: /a\n\nUser-agent: Bingbot\nAllow: /a/b\n\nUser-agent: *\nDisallow: /a/b'
    expect(match(txt, '/a/b', BINGBOT)).toEqual({ allow: true, line: 'Allow: /a/b' })
    expect(match(txt, '/a/c', BINGBOT)).toEqual({ allow: false, line: 'Disallow: /a' })
  })
  it('uses the groups of the most specific agent', () => {
    const IMAGE = 'Googlebot-Image/1.0'
    // either order: Google picks the Googlebot-Image group
    for (const txt of [
      'User-agent: Googlebot-Image\nDisallow: /images\n\nUser-agent: Googlebot\nAllow: /images',
      'User-agent: Googlebot\nAllow: /images\n\nUser-agent: Googlebot-Image\nDisallow: /images',
    ]) {
      expect(match(txt, '/images/a.png', IMAGE)).toEqual({ allow: false, line: 'Disallow: /images' })
      expect(match(txt, '/images/a.png', GOOGLEBOT)).toEqual({ allow: true, line: 'Allow: /images' })
    }
  })
  it('does not combine the groups of a less specific agent with the most specific one', () => {
    const txt = 'User-agent: Googlebot\nAllow: /a\n\nUser-agent: Googlebot-Image\nAllow: /a\n\nUser-agent: Googlebot\nDisallow: /a$'
    expect(match(txt, '/a', 'Googlebot-Image/1.0')).toEqual({ allow: true, line: 'Allow: /a' })
    expect(match(txt, '/a', GOOGLEBOT)).toEqual({ allow: false, line: 'Disallow: /a$' })
  })
  it('combines the groups of the most specific agent', () => {
    const txt = 'User-agent: Googlebot-Image\nDisallow: /a\n\nUser-agent: Googlebot\nDisallow: /a/b/c\n\nUser-agent: googlebot-image\nAllow: /a/b'
    expect(match(txt, '/a/b/c', 'Googlebot-Image/1.0')).toEqual({ allow: true, line: 'Allow: /a/b' })
  })
  it('ignores the less specific groups when the most specific ones do not match', () => {
    const txt = 'User-agent: Googlebot\nAllow: /x\n\nUser-agent: Googlebot-Image\nDisallow: /images\n\nUser-agent: Googlebot\nDisallow: /x/y'
    // Google: only the most specific group applies, the others are ignored
    expect(match(txt, '/x/y', 'Googlebot-Image/1.0')).toBeNull()
    expect(match(txt, '/images/a.png', 'Googlebot-Image/1.0')).toEqual({ allow: false, line: 'Disallow: /images' })
    expect(match(txt, '/x/y', GOOGLEBOT)).toEqual({ allow: false, line: 'Disallow: /x/y' })
  })
  it('lets the allow rules of a named group open a path under its own `Disallow: /`', () => {
    const txt = 'User-agent: Bingbot\nDisallow: /\nAllow: /public'
    expect(match(txt, '/public', BINGBOT)).toEqual({ allow: true, line: 'Allow: /public' })
    expect(match(txt, '/other', BINGBOT)).toEqual({ allow: false, line: 'Disallow: /' })
  })
  it('does not apply the * groups to an agent a group names', () => {
    // RFC 9309 2.2.1: the * groups apply only when no group matches the agent
    const txt = 'User-agent: Bingbot\nDisallow: /g\n\nUser-agent: *\nDisallow: /a\nAllow: /\n\nUser-agent: *\nDisallow: /?q='
    expect(match(txt, '/a/x', BINGBOT)).toBeNull()
    expect(match(txt, '/?q=1', BINGBOT)).toBeNull()
    expect(match(txt, '/g', BINGBOT)).toEqual({ allow: false, line: 'Disallow: /g' })
    // an agent no group names gets the combined * groups
    expect(match(txt, '/a/x')).toEqual({ allow: false, line: 'Disallow: /a' })
    expect(match(txt, '/?q=1')).toEqual({ allow: false, line: 'Disallow: /?q=' })
  })
  it('does not apply a `Disallow: /` in the * groups to an agent a group names', () => {
    const txt = 'User-agent: Bingbot\nDisallow: /g\n\nUser-agent: *\nDisallow: /\nAllow: /$'
    expect(match(txt, '/', BINGBOT)).toBeNull()
    expect(match(txt, '/x', BINGBOT)).toBeNull()
    expect(match(txt, '/x', BINGBOT, true)).toBeNull()
    expect(match(txt, '/')).toEqual({ allow: true, line: 'Allow: /$' })
    expect(match(txt, '/x')).toEqual({ allow: false, line: 'Disallow: /' })
  })
  it('compares the rules of a named group percent-encoded', () => {
    const txt = 'User-agent: Bingbot\nDisallow: /中文\nAllow: /中文/%e5%85%ac\n\nUser-agent: *\nDisallow: /'
    expect(match(txt, '/%E4%B8%AD%E6%96%87', BINGBOT)).toEqual({ allow: false, line: 'Disallow: /中文' })
    expect(match(txt, '/中文', BINGBOT)).toEqual({ allow: false, line: 'Disallow: /中文' })
    expect(match(txt, '/中文/公', BINGBOT)).toEqual({ allow: true, line: 'Allow: /中文/%e5%85%ac' })
  })
  it('skips the root disallow when asked', () => {
    const txt = 'User-agent: *\nDisallow: /\nDisallow: /admin'
    expect(match(txt, '/page', undefined, true)).toBeNull()
    expect(match(txt, '/admin', undefined, true)).toEqual({ allow: false, line: 'Disallow: /admin' })
  })
  it('matches the product token case-insensitively', () => {
    expect(match('User-agent: Bingbot\nDisallow: /g', '/g', 'BINGBOT/2.0')?.allow).toBe(false)
  })
  it('accepts groups that are not normalised yet', () => {
    const groups = [
      { userAgent: 'Bingbot', disallow: '/b' } as any,
      {
        disallow: ['/w'],
      } as any,
    ]
    expect(matchRobotsTxtRule(groups, '/b', 'bingbot/2.0')).toEqual({ allow: false, line: 'Disallow: /b' })
    expect(matchRobotsTxtRule(groups, '/w')).toEqual({ allow: false, line: 'Disallow: /w' })
  })
  it('matches nothing without groups', () => {
    expect(matchRobotsTxtRule([], '/', GOOGLEBOT)).toBeNull()
  })

  describe('product tokens', () => {
    const named = (token: string) => `User-agent: ${token}\nDisallow: /named\n\nUser-agent: *\nDisallow: /wildcard`
    const INSPECTION = 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)'

    it('does not match a group token that is only part of the product token', () => {
      // RFC 9309 2.2.1: the group must match the product token, `Google` is not `Googlebot`
      for (const ua of [GOOGLEBOT, INSPECTION, 'Googlebot-Image/1.0']) {
        expect(match(named('Google'), '/named', ua)).toBeNull()
        expect(match(named('Google'), '/wildcard', ua)).toEqual({ allow: false, line: 'Disallow: /wildcard' })
      }
      expect(match(named('bot'), '/wildcard', GOOGLEBOT)?.allow).toBe(false)
    })
    it('does not read tokens from the URLs and emails in the user agent', () => {
      // both carry `bing` or `google` only inside their URL
      expect(match(named('bing'), '/wildcard', BINGBOT)?.allow).toBe(false)
      expect(match(named('google'), '/wildcard', GOOGLEBOT)?.allow).toBe(false)
      expect(match(named('anthropic'), '/wildcard', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)')?.allow).toBe(false)
    })
    it('matches the product token case-insensitively', () => {
      for (const token of ['Googlebot', 'googlebot', 'GOOGLEBOT'])
        expect(match(named(token), '/named', GOOGLEBOT)).toEqual({ allow: false, line: 'Disallow: /named' })
    })
    it('ignores the text after the product token in a group value', () => {
      // Google: `googlebot/1.2` and `googlebot*` are equivalent to `googlebot`
      for (const token of ['Googlebot/2.1', 'googlebot*'])
        expect(match(named(token), '/named', GOOGLEBOT)).toEqual({ allow: false, line: 'Disallow: /named' })
    })
    it.each([
      ['Googlebot', GOOGLEBOT],
      ['Googlebot', 'Googlebot/2.1 (+http://www.google.com/bot.html)'],
      ['Googlebot', 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.204 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'],
      ['Googlebot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/131.0.6778.204 Safari/537.36'],
      ['Googlebot-Image', 'Googlebot-Image/1.0'],
      ['Google-InspectionTool', INSPECTION],
      ['Bingbot', BINGBOT],
      ['bingbot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36'],
      ['GPTBot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)'],
      ['ChatGPT-User', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot'],
      ['ClaudeBot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)'],
      ['Claude-User', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)'],
      ['PerplexityBot', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)'],
      ['Applebot', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)'],
      ['meta-webindexer', 'meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/web-crawlers)'],
      ['CCBot', 'CCBot/2.0 (https://commoncrawl.org/faq/)'],
      ['Bytespider', 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)'],
      ['AdsBot-Google', 'AdsBot-Google (+http://www.google.com/adsbot.html)'],
    ])('reads the %s token from a real user agent', (token, ua) => {
      expect(match(named(token), '/named', ua)).toEqual({ allow: false, line: 'Disallow: /named' })
      expect(match(named(token), '/wildcard', ua)).toBeNull()
    })
    it('does not apply an `Applebot-Extended` group to Applebot', () => {
      // Applebot-Extended is a robots.txt token only, Applebot does the crawling
      const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)'
      expect(match(named('Applebot-Extended'), '/named', ua)).toBeNull()
      expect(match(named('Applebot-Extended'), '/wildcard', ua)?.allow).toBe(false)
    })
    it('matches a group value that is not a product token against the whole user agent', () => {
      // `Node/simplecrawler` names simplecrawler, not every client sending `node`
      expect(match(named('Node/simplecrawler'), '/named', 'node')).toBeNull()
      expect(match(named('Node/simplecrawler'), '/named', 'Node/22.12.0')).toBeNull()
      expect(match(named('Node/simplecrawler'), '/named', 'Node/simplecrawler 1.1.9 (https://github.com/simplecrawler/simplecrawler)')?.allow).toBe(false)
    })
    it.each([
      ...new Set([
        ...AiBots,
        ...NonHelpfulBots,
      ]),
    ])('matches the module bot token %s', (token) => {
      expect(match(named(token), '/named', `Mozilla/5.0 (compatible; ${token}/1.0; +https://example.com/bot)`)?.allow).toBe(false)
      expect(match(named(token), '/named', `${token}/1.0`)?.allow).toBe(false)
    })
    it.each([
      // Google's crawler list gives these crawlers a second robots.txt token
      ['Googlebot-Image/1.0', 'Googlebot'],
      ['Googlebot-Video/1.0', 'Googlebot'],
      [INSPECTION, 'Googlebot'],
      ['Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Google-CloudVertexBot; +https://cloud.google.com/enterprise-search)', 'Googlebot'],
      ['GoogleOther-Image/1.0', 'GoogleOther'],
      ['GoogleOther-Video/1.0', 'GoogleOther'],
    ])('lets %s obey a %s group when no group names it', (ua, parent) => {
      expect(match(named(parent), '/named', ua)).toEqual({ allow: false, line: 'Disallow: /named' })
      expect(match(named(parent), '/wildcard', ua)).toBeNull()
    })
    it.each([
      'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
      'Mozilla/5.0 (compatible; YandexImages/3.0; +http://yandex.com/bots)',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 8_1 like Mac OS X) AppleWebKit/600.1.4 (KHTML, like Gecko) Version/8.0 Mobile/12B411 Safari/600.1.4 (compatible; YandexMobileBot/3.0; +http://yandex.com/bots)',
    ])('lets the Yandex crawler %s obey a `Yandex` group', (ua) => {
      // Yandex: `User-agent: Yandex` is used by all Yandex bots, a group naming the bot itself wins
      expect(match(named('Yandex'), '/named', ua)).toEqual({ allow: false, line: 'Disallow: /named' })
      expect(match(named('Yandex'), '/wildcard', ua)).toBeNull()
      const txt = 'User-agent: YandexBot\nDisallow: /bot\n\nUser-agent: Yandex\nDisallow: /all\n\nUser-agent: *\nDisallow: /wildcard'
      if (ua.includes('YandexBot/')) {
        expect(match(txt, '/bot', ua)?.allow).toBe(false)
        expect(match(txt, '/all', ua)).toBeNull()
      }
      else {
        expect(match(txt, '/all', ua)?.allow).toBe(false)
        expect(match(txt, '/bot', ua)).toBeNull()
      }
    })
    it.each([
      ['DuckDuckBot', 'Mozilla/5.0 (compatible; DuckDuckBot-Https/1.1; https://duckduckgo.com/duckduckbot)'],
      ['Baiduspider', 'Mozilla/5.0 (compatible; Baiduspider-render/2.0; +http://www.baidu.com/search/spider.html)'],
      ['A-B', 'A-B-C/1.0'],
      ['A', 'A-B-C/1.0'],
    ])('lets a hyphenated token obey its %s family group when no group names it', (parent, ua) => {
      expect(match(named(parent), '/named', ua)).toEqual({ allow: false, line: 'Disallow: /named' })
      expect(match(named(parent), '/wildcard', ua)).toBeNull()
    })
    it('prefers the nearest family group', () => {
      const txt = 'User-agent: A\nDisallow: /a\n\nUser-agent: A-B\nDisallow: /ab\n\nUser-agent: *\nDisallow: /wildcard'
      expect(match(txt, '/ab', 'A-B-C/1.0')?.allow).toBe(false)
      expect(match(txt, '/a', 'A-B-C/1.0')).toBeNull()
    })
    it('prefers the own group over the family group', () => {
      const ua = 'Mozilla/5.0 (compatible; Baiduspider-render/2.0; +http://www.baidu.com/search/spider.html)'
      const txt = 'User-agent: Baiduspider\nDisallow: /parent\n\nUser-agent: Baiduspider-render\nDisallow: /own\n\nUser-agent: *\nDisallow: /wildcard'
      expect(match(txt, '/own', ua)).toEqual({ allow: false, line: 'Disallow: /own' })
      expect(match(txt, '/parent', ua)).toBeNull()
    })
    it('never gives a Google crawler a `Google` family group', () => {
      // Google lists every token its crawlers obey, so its list wins over the family rule
      for (const ua of [
        'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)',
        'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Google-CloudVertexBot; +https://cloud.google.com/enterprise-search)',
        'Googlebot-Image/1.0',
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko; Google-Read-Aloud; +https://support.google.com/webmasters/answer/1061943)',
      ]) {
        expect(match(named('Google'), '/named', ua)).toBeNull()
        expect(match(named('Google'), '/wildcard', ua)?.allow).toBe(false)
      }
      const txt = 'User-agent: Google\nDisallow: /google\n\nUser-agent: Googlebot\nDisallow: /googlebot'
      expect(match(txt, '/googlebot', 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)')?.allow).toBe(false)
      expect(match(txt, '/google', 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)')).toBeNull()
    })
    it('does not give the second token to other crawlers', () => {
      expect(match(named('Yandex'), '/named', GOOGLEBOT)).toBeNull()
      expect(match(named('Googlebot'), '/named', 'GoogleOther')).toBeNull()
      expect(match(named('GoogleOther'), '/named', GOOGLEBOT)).toBeNull()
    })
  })
})

describe('wildcardBlocksAllPaths', () => {
  const blocks = (robotsTxt: string) => wildcardBlocksAllPaths(parseRobotsTxt(robotsTxt).groups)

  it.each([
    'User-agent: *\nDisallow: /',
    'User-agent: *\nDisallow: /\nAllow: /blog',
    'User-agent: *\nDisallow: /\nDisallow: /$',
    'User-agent: *\nDisallow: /\nAllow: /$x',
    'User-agent: *\nDisallow: /admin\n\nUser-agent: *\nDisallow: /',
    // groups naming other agents do not open the site to everyone
    'User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nAllow: /',
  ])('blocks the site: %j', (txt) => {
    expect(blocks(txt)).toBe(true)
  })
  it.each([
    'User-agent: *\nDisallow: /\nAllow: /',
    'User-agent: *\nDisallow: /\nAllow: /$',
    'User-agent: *\nDisallow: /\nAllow: /$\nAllow: /public',
    'User-agent: *\nDisallow: /\n\nUser-agent: *\nAllow: /$',
  ])('keeps the site indexable when the root is allowed back: %j', (txt) => {
    expect(blocks(txt)).toBe(false)
  })
  // never blocks a site the literal `Disallow: /` check left open
  it.each([
    'User-agent: *\nDisallow: /*',
    'User-agent: *\nDisallow: /*\nAllow: /a/*',
    'User-agent: *\nDisallow: /$',
    'User-agent: *\nDisallow: /admin',
    'User-agent: Googlebot\nDisallow: /',
    'User-agent: *\nDisallow:',
    '',
  ])('keeps the site indexable without a wildcard `Disallow: /`: %j', (txt) => {
    expect(blocks(txt)).toBe(false)
  })
  it('reads groups edited after they were normalised', () => {
    // the module merges the top-level `disallow` into the normalised * group
    const groups = parseRobotsTxt('User-agent: *\nDisallow: /admin').groups.map(normalizeGroup)
    groups[0]!.disallow.push('/')
    expect(wildcardBlocksAllPaths(groups)).toBe(true)
    groups[0]!.allow.push('/$')
    expect(wildcardBlocksAllPaths(groups)).toBe(false)
  })
  it('accepts groups that are not normalised yet', () => {
    const blocked = { userAgent: '*', disallow: '/' } as any
    const allowedBack = { userAgent: '*', disallow: '/', allow: '/' } as any
    expect(wildcardBlocksAllPaths([blocked])).toBe(true)
    expect(wildcardBlocksAllPaths([allowedBack])).toBe(false)
  })
})
