import fsp from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { generateRobotsTxt, parseRobotsTxt, validateRobots } from '../../src/runtime/util'

describe('robotsTxtParser', () => {
  it('yoast', async () => {
    // read fixture yoastRobots.txt
    const robotsTxt = await fsp.readFile('./test/fixtures/data/yoastRobots.txt', { encoding: 'utf-8' })
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/wp-json/",
              "/?s=*",
              "/search/*",
              "/cdn-cgi/bm/cv/",
              "/cdn-cgi/challenge-platform/",
            ],
            "userAgent": [
              "*",
            ],
          },
          {
            "allow": [],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/",
            ],
            "userAgent": [
              "Nuclei",
              "WikiDo",
              "Riddler",
              "PetalBot",
              "Zoominfobot",
              "Go-http-client",
              "Node/simplecrawler",
              "CazoodleBot",
              "dotbot/1.0",
              "Gigabot",
              "Barkrowler",
              "BLEXBot",
              "magpie-crawler",
            ],
          },
        ],
        "sitemaps": [
          "https://yoast.com/sitemap_index.xml",
        ],
        "warnings": [],
      }
    `)
  })

  it('squareSpace', async () => {
    // read fixture yoastRobots.txt
    const robotsTxt = await fsp.readFile('./test/fixtures/data/squareSpace.txt', { encoding: 'utf-8' })
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [
              "/api/ui-extensions/",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/config",
              "/search",
              "/account$",
              "/account/",
              "/commerce/digital-download/",
              "/api/",
              "/static/",
              "/*?author=*",
              "/*&author=*",
              "/*?tag=*",
              "/*&tag=*",
              "/*?month=*",
              "/*&month=*",
              "/*?view=*",
              "/*&view=*",
              "/*?format=json",
              "/*&format=json",
              "/*?format=page-context",
              "/*&format=page-context",
              "/*?format=main-content",
              "/*&format=main-content",
              "/*?format=json-pretty",
              "/*&format=json-pretty",
              "/*?format=ical",
              "/*&format=ical",
              "/*?reversePaginate=*",
              "/*&reversePaginate=*",
            ],
            "userAgent": [
              "AdsBot-Google",
            ],
          },
          {
            "allow": [
              "/api/ui-extensions/",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/config",
              "/search",
              "/account$",
              "/account/",
              "/commerce/digital-download/",
              "/api/",
              "/static/",
              "/*?author=*",
              "/*&author=*",
              "/*?tag=*",
              "/*&tag=*",
              "/*?month=*",
              "/*&month=*",
              "/*?view=*",
              "/*&view=*",
              "/*?format=json",
              "/*&format=json",
              "/*?format=page-context",
              "/*&format=page-context",
              "/*?format=main-content",
              "/*&format=main-content",
              "/*?format=json-pretty",
              "/*&format=json-pretty",
              "/*?format=ical",
              "/*&format=ical",
              "/*?reversePaginate=*",
              "/*&reversePaginate=*",
            ],
            "userAgent": [
              "AdsBot-Google-Mobile",
            ],
          },
          {
            "allow": [
              "/api/ui-extensions/",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/config",
              "/search",
              "/account$",
              "/account/",
              "/commerce/digital-download/",
              "/api/",
              "/static/",
              "/*?author=*",
              "/*&author=*",
              "/*?tag=*",
              "/*&tag=*",
              "/*?month=*",
              "/*&month=*",
              "/*?view=*",
              "/*&view=*",
              "/*?format=json",
              "/*&format=json",
              "/*?format=page-context",
              "/*&format=page-context",
              "/*?format=main-content",
              "/*&format=main-content",
              "/*?format=json-pretty",
              "/*&format=json-pretty",
              "/*?format=ical",
              "/*&format=ical",
              "/*?reversePaginate=*",
              "/*&reversePaginate=*",
            ],
            "userAgent": [
              "AdsBot-Google-Mobile-Apps",
            ],
          },
          {
            "allow": [
              "/api/ui-extensions/",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/config",
              "/search",
              "/account$",
              "/account/",
              "/commerce/digital-download/",
              "/api/",
              "/static/",
              "/*?author=*",
              "/*&author=*",
              "/*?tag=*",
              "/*&tag=*",
              "/*?month=*",
              "/*&month=*",
              "/*?view=*",
              "/*&view=*",
              "/*?format=json",
              "/*&format=json",
              "/*?format=page-context",
              "/*&format=page-context",
              "/*?format=main-content",
              "/*&format=main-content",
              "/*?format=json-pretty",
              "/*&format=json-pretty",
              "/*?format=ical",
              "/*&format=ical",
              "/*?reversePaginate=*",
              "/*&reversePaginate=*",
            ],
            "userAgent": [
              "*",
            ],
          },
        ],
        "sitemaps": [
          "https: //www.example.com/sitemap.xml",
        ],
        "warnings": [],
      }
    `)
  })

  it('robots #36', async () => {
    // read fixture yoastRobots.txt
    const robotsTxt = await fsp.readFile('./test/fixtures/data/issue36.txt', { encoding: 'utf-8' })
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "",
            ],
            "host": "https://doyban.com",
            "userAgent": [
              "*",
            ],
          },
        ],
        "sitemaps": [
          "https://doyban.com/sitemap.xml",
        ],
        "warnings": [],
      }
    `)
  })

  it('yandex', async () => {
    // read fixture yandex.txt
    const robotsTxt = await fsp.readFile('./test/fixtures/data/yandex.txt', { encoding: 'utf-8' })
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/cdn-cgi/challenge-platform/",
            ],
            "userAgent": [
              "*",
            ],
          },
          {
            "allow": [],
            "cleanParam": [
              "s /forum/index.php",
              "s /forum/showthread.php",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "",
            ],
            "userAgent": [
              "Yandex",
            ],
          },
        ],
        "sitemaps": [
          "https://yoast.com/sitemap_index.xml",
        ],
        "warnings": [],
      }
    `)
  })

  it('case-insensitive startgroupline', async () => {
    // read fixture startgroupRobots.txt
    const robotsTxt = await fsp.readFile('./test/fixtures/data/startgroupRobots.txt', { encoding: 'utf-8' })
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [
              "/bar",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/foo",
            ],
            "userAgent": [
              "ExampleBot",
            ],
          },
          {
            "allow": [
              "/boo",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/baz",
            ],
            "userAgent": [
              "examplebot",
            ],
          },
          {
            "allow": [],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/invalid",
            ],
            "userAgent": [
              "",
            ],
          },
          {
            "allow": [],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [
              "/star",
            ],
            "userAgent": [
              "*",
            ],
          },
        ],
        "sitemaps": [],
        "warnings": [],
      }
    `)
  })

  it('collects errors', async () => {
    // read fixture startgroupRobots.txt
    expect(parseRobotsTxt(`
User-Agent: *
Disallow: /foo
Unknown: /bar
    `).errors).toMatchInlineSnapshot(`
      [
        "L3: Unknown directive unknown ",
      ]
    `)
  })

  it('comments do not error', async () => {
    const robotsTxt = await fsp.readFile('./test/fixtures/data/comments.txt', { encoding: 'utf-8' })
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [
              "/",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [],
            "disallow": [],
            "userAgent": [
              "*",
            ],
          },
        ],
        "sitemaps": [],
        "warnings": [],
      }
    `)
  })

  it('content-usage directive parsing', () => {
    const robotsTxt = `
User-Agent: *
Allow: /
Content-Usage: bots=y
Content-Usage: /public/ train-ai=y
Content-Usage: /restricted/ train-ai=n, ai-output=n
    `
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [
              "/",
            ],
            "comment": [],
            "contentSignal": [],
            "contentUsage": [
              "bots=y",
              "/public/ train-ai=y",
              "/restricted/ train-ai=n, ai-output=n",
            ],
            "disallow": [],
            "userAgent": [
              "*",
            ],
          },
        ],
        "sitemaps": [],
        "warnings": [],
      }
    `)
  })

  it('content-usage validation errors', () => {
    const robotsTxt = `
User-Agent: *
Content-Usage: invalid-preference
Content-Usage: invalid-path ai=n
Content-Usage:
    `
    expect(parseRobotsTxt(robotsTxt).errors).toEqual([])
  })

  it('content-signal directive parsing', () => {
    const robotsTxt = `
User-Agent: *
Allow: /
Content-Signal: ai-train=no
Content-Signal: /public/ search=yes, ai-input=yes
Content-Signal: /restricted/ ai-train=no, ai-input=no
    `
    expect(parseRobotsTxt(robotsTxt)).toMatchInlineSnapshot(`
      {
        "errors": [],
        "groups": [
          {
            "allow": [
              "/",
            ],
            "comment": [],
            "contentSignal": [
              "ai-train=no",
              "/public/ search=yes, ai-input=yes",
              "/restricted/ ai-train=no, ai-input=no",
            ],
            "contentUsage": [],
            "disallow": [],
            "userAgent": [
              "*",
            ],
          },
        ],
        "sitemaps": [],
        "warnings": [],
      }
    `)
  })

  it('keeps a group with only AI preference lines apart from the next group', () => {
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
    expect(parsed.warnings).toEqual([
      'Group "*" has no allow or disallow rules. Crawlers that only read allow and disallow rules merge it with the next group.',
      'Group "ClaudeBot" has no allow or disallow rules. Crawlers that only read allow and disallow rules merge it with the next group.',
    ])
    // the generated groups mirror the file, without added rules
    expect(generateRobotsTxt(parsed)).toBe(`User-agent: *
Content-Usage: train-ai=n

User-agent: GPTBot
Disallow: /private

User-agent: ClaudeBot
Content-Signal: ai-train=no

User-agent: Bingbot
Allow: /
`)
  })

  it('does not unblock an agent whose group has only AI preference lines', () => {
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
  })

  it('keeps a robots.txt with only AI preference lines', () => {
    const parsed = validateRobots(parseRobotsTxt('User-agent: *\nContent-Usage: train-ai=n\n'))
    expect(parsed.errors).toEqual([])
    expect(parsed.warnings).toEqual([])
    expect(parsed.groups.map(g => g.contentUsage)).toEqual([
      ['train-ai=n'],
    ])
  })

  it('adds an AI preference line before the first user-agent to the first group', () => {
    const parsed = validateRobots(parseRobotsTxt('Content-Signal: ai-train=no\nUser-agent: *\nAllow: /\n'))
    expect(parsed.groups.map(g => [g.userAgent, g.contentSignal])).toEqual([
      [
        ['*'],
        ['ai-train=no'],
      ],
    ])
  })
})
