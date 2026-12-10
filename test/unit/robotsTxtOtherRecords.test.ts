import { describe, expect, it } from 'vitest'
import { generateRobotsTxt, parseRobotsTxt, validateRobots } from '../../src/runtime/util'

describe('robots.txt other records', () => {
  it('keeps unknown records such as Crawl-delay in their group', () => {
    const robotsTxt = `User-agent: *
Disallow: /admin

User-agent: bingbot
Crawl-delay: 5
Disallow: /x
Request-rate: 1/10 # one page every 10 seconds
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([
      'L4: Unknown directive crawl-delay, kept as is.',
      'L6: Unknown directive request-rate, kept as is.',
    ])
    expect(generateRobotsTxt(parsed)).toMatchInlineSnapshot(`
      "User-agent: *
      Disallow: /admin

      User-agent: bingbot
      Disallow: /x
      Crawl-delay: 5
      Request-rate: 1/10
      "
    `)
  })

  it('drops unknown records before the first user-agent', () => {
    const parsed = parseRobotsTxt(`Crawl-delay: 5
User-agent: *
Disallow: /x
`)
    expect(parsed.errors).toEqual(['L0: Unknown directive crawl-delay '])
    expect(generateRobotsTxt(parsed)).not.toContain('Crawl-delay')
  })

  it('keeps a record in a group without rules for that group only', () => {
    const robotsTxt = `User-agent: dotbot
Crawl-delay: 10

User-agent: *
Disallow: /admin
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(parsed.errors).toEqual([])
    expect(generateRobotsTxt(parsed)).toBe(robotsTxt)
  })

  it('keeps a record in the last group when that group has no rules', () => {
    const robotsTxt = `User-agent: *
Disallow: /admin

User-agent: dotbot
Crawl-delay: 10
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(parsed.errors).toEqual([])
    expect(generateRobotsTxt(parsed)).toBe(robotsTxt)
  })
})
