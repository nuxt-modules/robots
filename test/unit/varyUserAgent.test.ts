import { describe, expect, it } from 'vitest'
import { withUserAgentVary } from '../../src/runtime/vary'
import { matchRobotsTxtRuleForEveryUserAgent, normalizeGroup, robotsTxtVariesByUserAgent } from '../../src/util'

const groups = (...input: Parameters<typeof normalizeGroup>[0][]) => input.map(normalizeGroup)

describe('robotsTxtVariesByUserAgent', () => {
  it('is false without a named group', () => {
    expect(robotsTxtVariesByUserAgent(groups({
      userAgent: '*',
      disallow: ['/admin'],
    }), '/admin')).toBe(false)
  })

  it('is true when a named group blocks a path the * groups allow', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/admin'],
    }, {
      userAgent: ['GPTBot', 'CCBot'],
      disallow: ['/'],
    })
    expect(robotsTxtVariesByUserAgent(rules, '/')).toBe(true)
  })

  it('is false when every group blocks the path', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/admin'],
    }, {
      userAgent: 'GPTBot',
      disallow: ['/'],
    })
    expect(robotsTxtVariesByUserAgent(rules, '/admin')).toBe(false)
  })

  it('is true when a named group allows a path the * groups block', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/admin'],
    }, {
      userAgent: 'Googlebot',
      disallow: ['/private'],
    })
    expect(robotsTxtVariesByUserAgent(rules, '/admin')).toBe(true)
    expect(robotsTxtVariesByUserAgent(rules, '/blog')).toBe(false)
  })

  it('reads a group token with a version or a trailing *', () => {
    const rules = groups({ userAgent: '*', disallow: [] }, {
      userAgent: 'Mediapartners-Google*',
      disallow: ['/'],
    })
    expect(robotsTxtVariesByUserAgent(rules, '/')).toBe(true)
  })

  it('reads a group value that is not a product token', () => {
    const rules = groups({ userAgent: '*', disallow: [] }, {
      userAgent: 'Node/simplecrawler',
      disallow: ['/'],
    })
    expect(robotsTxtVariesByUserAgent(rules, '/')).toBe(true)
  })

  it('checks each named group on its own, so an overlapping phrase group still varies', () => {
    const rules = groups({ userAgent: '*', disallow: [] }, {
      userAgent: 'Bot',
      allow: ['/docs'],
    }, {
      userAgent: 'Bot/preview',
      disallow: ['/docs'],
    })
    expect(robotsTxtVariesByUserAgent(rules, '/docs')).toBe(true)
  })

  it('keeps the inheritance of a preference-only group that shares an agent with a rule group', () => {
    const rules = groups(
      {
        userAgent: '*',
        disallow: ['/docs'],
      },
      {
        userAgent: 'AliasBot',
        disallow: ['/docs'],
      },
      {
        userAgent: ['AliasBot', 'OtherBot'],
        contentUsage: ['train-ai=n'],
        _inheritWildcardRules: true,
      },
    )
    expect(robotsTxtVariesByUserAgent(rules, '/docs')).toBe(true)
  })

  it('combines the groups that name the same crawler', () => {
    const rules = groups(
      {
        userAgent: '*',
        disallow: ['/docs'],
      },
      {
        userAgent: 'SearchBot',
        disallow: ['/docs'],
      },
      {
        userAgent: 'SearchBot',
        allow: ['/doc'],
      },
    )
    expect(robotsTxtVariesByUserAgent(rules, '/docs')).toBe(false)
  })

  it('is false for a robots.txt group with only AI preference lines, which keeps the * rules', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/admin'],
    }, {
      userAgent: 'GPTBot',
      contentUsage: ['train-ai=n'],
      _inheritWildcardRules: true,
    })
    expect(robotsTxtVariesByUserAgent(rules, '/admin')).toBe(false)
    expect(robotsTxtVariesByUserAgent(rules, '/')).toBe(false)
  })
})

describe('matchRobotsTxtRuleForEveryUserAgent', () => {
  it('allows a path that a named group allows', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/catalog/'],
    }, {
      userAgent: 'Googlebot',
      allow: ['/catalog/'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/catalog/shoes')).toBeNull()
  })

  it('returns the * rule when every group blocks the path', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/private/'],
    }, {
      userAgent: 'Googlebot',
      disallow: ['/private/'],
    }, {
      userAgent: 'GPTBot',
      disallow: ['/'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/private/a')).toEqual({ allow: false, line: 'Disallow: /private/' })
  })

  it('allows a path that only a named group blocks', () => {
    const rules = groups({ userAgent: '*', disallow: [] }, {
      userAgent: 'GPTBot',
      disallow: ['/'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/')).toBeNull()
  })

  it('keeps the * rules for a robots.txt group with only AI preference lines', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/admin'],
    }, {
      userAgent: 'GPTBot',
      contentUsage: ['train-ai=n'],
      _inheritWildcardRules: true,
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/admin')).toEqual({ allow: false, line: 'Disallow: /admin' })
  })
})

describe('matchRobotsTxtRuleForEveryUserAgent with phrase groups', () => {
  it('allows a path that a token group allows beside a phrase group that blocks it', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/x'],
    }, {
      userAgent: 'Bot',
      allow: ['/x'],
    }, {
      userAgent: 'Bot/preview',
      disallow: ['/x'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/x')).toBeNull()
  })

  it('blocks a path that every group blocks', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/x'],
    }, {
      userAgent: 'Bot',
      disallow: ['/x'],
    }, {
      userAgent: 'Bot/preview',
      disallow: ['/x'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/x')).toEqual({ allow: false, line: 'Disallow: /x' })
  })

  it('reads a phrase group on its own, even when its words name another group', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/x'],
    }, {
      userAgent: 'Preview',
      disallow: ['/x/'],
    }, {
      userAgent: 'Bot preview',
      allow: ['/x'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/x/a')).toBeNull()
  })

  it('combines the groups that name the same agent, ignoring case and version', () => {
    const rules = groups({
      userAgent: '*',
      disallow: ['/x'],
    }, {
      userAgent: 'Bot',
      disallow: ['/x'],
    }, {
      userAgent: 'bot/2.1',
      allow: ['/x/a'],
    })
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/x/a')).toBeNull()
    expect(matchRobotsTxtRuleForEveryUserAgent(rules, '/x/b')).toEqual({ allow: false, line: 'Disallow: /x' })
  })
})

describe('withUserAgentVary', () => {
  it('adds User-Agent once', () => {
    expect(withUserAgentVary(undefined)).toBe('User-Agent')
    expect(withUserAgentVary('Accept-Encoding')).toBe('Accept-Encoding, User-Agent')
    expect(withUserAgentVary('accept-encoding, user-agent')).toBe('accept-encoding, user-agent')
    expect(withUserAgentVary('*')).toBe('*')
  })
})
