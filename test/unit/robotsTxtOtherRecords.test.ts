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
      'L4: Unknown directive crawl-delay. Robots does not interpret it.',
      'L6: Unknown directive request-rate. Robots does not interpret it.',
    ])
    expect(generateRobotsTxt(parsed)).toBe(`User-agent: *
Disallow: /admin

User-agent: bingbot
Crawl-delay: 5
Request-rate: 1/10
Disallow: /x
`)
  })

  it('keeps the groups as they are and writes a record under its user-agent line', () => {
    const robotsTxt = `User-agent: *
Crawl-delay: 5
User-agent: Googlebot
Disallow: /private
`
    const parsed = validateRobots(parseRobotsTxt(robotsTxt))
    expect(parsed.groups.map(g => [g.userAgent, g.disallow])).toEqual([
      [
        ['*', 'Googlebot'],
        ['/private'],
      ],
    ])
    expect(generateRobotsTxt(parsed)).toBe(robotsTxt)
  })

  it('does not move a record to a later user-agent', () => {
    const parsed = validateRobots(parseRobotsTxt(`User-agent: dotbot
Crawl-delay: 10

User-agent: *
Disallow: /admin
`))
    expect(parsed.groups.map(g => g.userAgent)).toEqual([
      ['dotbot', '*'],
    ])
    expect(generateRobotsTxt(parsed)).toBe(`User-agent: dotbot
Crawl-delay: 10
User-agent: *
Disallow: /admin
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

  it('drops a group with only unknown records, as before', () => {
    const parsed = validateRobots(parseRobotsTxt(`User-agent: *
Disallow: /admin

User-agent: dotbot
Crawl-delay: 10
`))
    expect(parsed.errors).toEqual(['Group "dotbot" has no allow or disallow rules. You must provide one of either.'])
    expect(generateRobotsTxt(parsed)).not.toContain('dotbot')
  })
})
