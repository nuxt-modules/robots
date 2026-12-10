import { describe, expect, it } from 'vitest'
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
