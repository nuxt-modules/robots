import type { RobotsGroupResolved } from '../../src/runtime/types'
import { describe, expect, it } from 'vitest'
import { generateRobotsTxt, matchPathToRule, matchRobotsTxtRule, normalizeGroup, parseRobotsTxt, validateRobots, wildcardBlocksAllPaths } from '../../src/runtime/util'

describe('robots.txt AI preference lines', () => {
  it('writes a preference line under its user-agent line, not after the next agent', () => {
    const robotsTxt = `User-agent: *
Content-Usage: train-ai=n
User-agent: GPTBot
Disallow: /private

User-agent: ClaudeBot
Content-Signal: ai-train=no
User-agent: Bingbot
Allow: /
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(parsed.errors).toEqual([])
    // crawlers that read only allow and disallow rules see one group per pair, so the crawl rules stay as written
    expect(parsed.groups.map(g => ({ userAgent: g.userAgent, disallow: g.disallow, allow: g.allow }))).toEqual([
      {
        userAgent: ['*', 'GPTBot'],
        disallow: ['/private'],
        allow: [],
      },
      {
        userAgent: ['ClaudeBot', 'Bingbot'],
        disallow: [],
        allow: ['/'],
      },
    ])
    expect(generateRobotsTxt(parsed)).toBe(robotsTxt)
  })

  it('warns that crawlers which read only allow and disallow rules join the agents', () => {
    const parsed = validateRobots(parseRobotsTxt(`User-agent: *
Content-Usage: train-ai=n
User-agent: GPTBot
Disallow: /private
`))
    expect(parsed.warnings).toEqual([
      'L1: Content-Usage sits between the user-agent lines "*" and "GPTBot". Crawlers that read only Allow and Disallow rules join them into one group.',
    ])
  })

  it('keeps the order of the lines under a user-agent line', () => {
    const robotsTxt = `User-agent: *
Content-Signal: ai-train=no
Crawl-delay: 5
Content-Usage: train-ai=n
User-agent: GPTBot
Disallow: /private
`
    expect(generateRobotsTxt(validateRobots(parseRobotsTxt(robotsTxt)))).toBe(robotsTxt)
  })

  it('does not unblock an agent whose preference lines come before the next agent', () => {
    const robotsTxt = `User-agent: GPTBot
Content-Usage: train-ai=n

User-agent: *
Disallow: /
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(generateRobotsTxt(parsed)).toBe(`User-agent: GPTBot
Content-Usage: train-ai=n
User-agent: *
Disallow: /
`)
    expect(matchRobotsTxtRule(parsed.groups, '/page', 'GPTBot/1.0')?.allow).toBe(false)
    expect(wildcardBlocksAllPaths(parsed.groups)).toBe(true)
  })

  it('keeps a robots.txt with only AI preference lines', () => {
    const parsed = validateRobots(parseRobotsTxt('User-agent: *\nContent-Usage: train-ai=n\n'))
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([])
    expect(generateRobotsTxt(parsed)).toBe('User-agent: *\nContent-Usage: train-ai=n\n')
  })

  it('keeps a last group with only AI preference lines, and gives it the "*" rules', () => {
    const parsed = validateRobots(parseRobotsTxt(`User-agent: *
Disallow: /admin

User-agent: ClaudeBot
Content-Signal: ai-train=no
`))
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([
      'Group "ClaudeBot" has only AI preference lines. These user agents follow the "*" Allow and Disallow rules, unless another group with rules names them.',
    ])
    expect(generateRobotsTxt(parsed)).toBe(`User-agent: *
Disallow: /admin

User-agent: ClaudeBot
Disallow: /admin
Content-Signal: ai-train=no
`)
  })

  it('validates a preference line under an earlier user-agent line', () => {
    const parsed = validateRobots(parseRobotsTxt(`User-agent: *
Content-Usage: train-ai=maybe
User-agent: GPTBot
Disallow: /private
`))
    expect(parsed.errors).toEqual([
      'Content-Usage value "maybe" for "train-ai" is invalid. Valid values: y, n.',
    ])
  })

  it('leaves preference lines after the rules where they were', () => {
    const robotsTxt = `User-agent: *
Disallow: /private
Content-Usage: train-ai=n
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(parsed.groups[0]!.contentUsage).toEqual(['train-ai=n'])
    expect(generateRobotsTxt(parsed)).toBe(robotsTxt)
  })
})

// the groups of a merged robots.txt, as the module serves them: normalised, then read back from the runtime config
function mergedGroups(robotsTxt: string, configGroups: RobotsGroupResolved[] = []): RobotsGroupResolved[] {
  const parsed = validateRobots(parseRobotsTxt(robotsTxt))
  return JSON.parse(JSON.stringify([
    ...configGroups,
    ...parsed.groups,
  ].map(normalizeGroup))).map(normalizeGroup)
}

// how a crawler reads the served robots.txt (RFC 9309 2.2.1): it obeys only the groups naming it,
// and reads the "*" groups only when no group names it
function servedAllows(robotsTxt: string, agent: string, path: string): boolean {
  const groups = parseRobotsTxt(robotsTxt).groups
  const named = groups.filter(g => g.userAgent.some(ua => ua.toLowerCase() === agent.toLowerCase()))
  const own = named.length
    ? named
    : groups.filter(g => g.userAgent.includes('*'))
  const rules = own.flatMap(g => normalizeGroup({ ...g, _normalized: false } as RobotsGroupResolved)._rules || [])
  return matchPathToRule(path, rules)?.allow !== false
}

describe('robots.txt group with only AI preference lines', () => {
  const robotsTxt = `User-agent: *
Disallow: /private

User-agent: ClaudeBot
Content-Signal: ai-train=no
`

  it('serves the "*" rules to the agent, as the page decision uses them', () => {
    const groups = mergedGroups(robotsTxt)
    const served = generateRobotsTxt({ groups, sitemaps: [] })
    expect(served).toBe(`User-agent: *
Disallow: /private

User-agent: ClaudeBot
Disallow: /private
Content-Signal: ai-train=no
`)
    expect(matchRobotsTxtRule(groups, '/private', 'ClaudeBot/1.0')?.allow).toBe(false)
    expect(servedAllows(served, 'ClaudeBot', '/private')).toBe(false)
    expect(servedAllows(served, 'ClaudeBot', '/page')).toBe(true)
  })

  it('combines the "*" rules of every group, config groups too', () => {
    const groups = mergedGroups(`User-agent: *
Disallow: /drafts
Allow: /drafts/open

User-agent: ClaudeBot
Content-Signal: ai-train=no
`, [
      normalizeGroup({
        userAgent: ['*'],
        disallow: ['/private', ''],
      }),
    ])
    const served = generateRobotsTxt({ groups, sitemaps: [] })
    expect(served).toContain(`User-agent: ClaudeBot
Allow: /drafts/open
Disallow: /private
Disallow: /drafts
Content-Signal: ai-train=no
`)
    for (const path of [
      '/private',
      '/drafts',
      '/drafts/open',
      '/page',
    ]) {
      // the agent reads the same rules as an agent that no group names
      expect(servedAllows(served, 'ClaudeBot', path)).toBe(servedAllows(served, 'OtherBot', path))
      expect(servedAllows(served, 'ClaudeBot', path)).toBe(matchRobotsTxtRule(groups, path, 'ClaudeBot/1.0')?.allow !== false)
    }
  })

  it('gives the page decision the "*" rules the served group carries', () => {
    const groups = mergedGroups(`User-agent: *
Disallow: /test$

User-agent: ClaudeBot
Content-Signal: ai-train=no
`)
    const served = generateRobotsTxt({ groups, sitemaps: [] })
    expect(served).toContain('User-agent: ClaudeBot\nDisallow: /test$\n')
    expect(matchRobotsTxtRule(groups, '/test', 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)')).toEqual({ allow: false, line: 'Disallow: /test$' })
    for (const path of [
      '/test',
      '/test/a',
      '/page',
    ])
      expect(matchRobotsTxtRule(groups, path, 'ClaudeBot/1.0')?.allow !== false).toBe(servedAllows(served, 'ClaudeBot', path))
  })

  it('gives the page decision no "*" rules when another group with rules names the agent', () => {
    const groups = mergedGroups(`User-agent: *
Disallow: /private

User-agent: ClaudeBot
Disallow: /drafts

User-agent: ClaudeBot
Content-Signal: ai-train=no
`)
    const served = generateRobotsTxt({ groups, sitemaps: [] })
    for (const path of [
      '/private',
      '/drafts',
    ])
      expect(matchRobotsTxtRule(groups, path, 'ClaudeBot/1.0')?.allow !== false).toBe(servedAllows(served, 'ClaudeBot', path))
    expect(matchRobotsTxtRule(groups, '/private', 'ClaudeBot/1.0')).toBeNull()
  })

  it('writes no rules when another group with rules names the agent', () => {
    const groups = mergedGroups(`User-agent: *
Disallow: /private

User-agent: claudebot
Disallow: /drafts

User-agent: ClaudeBot
Content-Signal: ai-train=no
`)
    expect(generateRobotsTxt({ groups, sitemaps: [] })).toContain('User-agent: ClaudeBot\nContent-Signal: ai-train=no\n')
  })

  it('writes no rules when another group with rules names one of its agents', () => {
    const groups = mergedGroups(`User-agent: *
Disallow: /private

User-agent: GPTBot
Disallow: /drafts

User-agent: ClaudeBot
User-agent: GPTBot
Content-Signal: ai-train=no
`)
    expect(generateRobotsTxt({ groups, sitemaps: [] })).toContain('User-agent: ClaudeBot\nUser-agent: GPTBot\nContent-Signal: ai-train=no\n')
  })

  it('writes no rules when the "*" groups have none', () => {
    const groups = mergedGroups(`User-agent: *
Disallow:

User-agent: ClaudeBot
Content-Signal: ai-train=no
`)
    expect(generateRobotsTxt({ groups, sitemaps: [] })).toContain('User-agent: ClaudeBot\nContent-Signal: ai-train=no\n')
  })

  it('keeps a config group with only AI preference lines as written', () => {
    const groups = [
      normalizeGroup({
        userAgent: ['*'],
        disallow: ['/private'],
      }),
      normalizeGroup({
        userAgent: ['ClaudeBot'],
        contentSignal: ['ai-train=no'],
      }),
    ]
    expect(generateRobotsTxt({ groups, sitemaps: [] })).toBe(`User-agent: *
Disallow: /private

User-agent: ClaudeBot
Content-Signal: ai-train=no
`)
  })
})
