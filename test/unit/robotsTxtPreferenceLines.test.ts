import { describe, expect, it } from 'vitest'
import { generateRobotsTxt, matchRobotsTxtRule, parseRobotsTxt, validateRobots, wildcardBlocksAllPaths } from '../../src/runtime/util'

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

  it('keeps a last group with only AI preference lines, and warns that it has no crawl rules', () => {
    const parsed = validateRobots(parseRobotsTxt(`User-agent: *
Disallow: /admin

User-agent: ClaudeBot
Content-Signal: ai-train=no
`))
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([
      'Group "ClaudeBot" has only AI preference lines. It has no Allow or Disallow rules, so these user agents do not follow the "*" rules.',
    ])
    expect(generateRobotsTxt(parsed)).toBe(`User-agent: *
Disallow: /admin

User-agent: ClaudeBot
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
