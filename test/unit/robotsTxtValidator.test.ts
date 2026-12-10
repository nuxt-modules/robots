import { describe, expect, it } from 'vitest'
import { validateRobots } from '../../src/runtime/util'

describe('robotsTxtValidator', () => {
  it('basic', async () => {
    const { errors } = validateRobots({
      errors: [],
      sitemaps: [],
      groups: [
        {
          allow: [],
          comment: [],
          disallow: [],
          userAgent: [
            'Nuclei',
            'WikiDo',
            'Riddler',
            'PetalBot',
            'Zoominfobot',
            'Go-http-client',
            'Node/simplecrawler',
            'CazoodleBot',
            'dotbot/1.0',
            'Gigabot',
            'Barkrowler',
            'BLEXBot',
            'magpie-crawler',
          ],
        },
        {
          allow: [],
          comment: [],
          disallow: [
            'invalid/',
            '-also-invalid',
          ],
          userAgent: [
            '*',
          ],
        },
      ],
    })
    expect(errors).toMatchInlineSnapshot(`
      [
        "Group "Nuclei, WikiDo, Riddler, PetalBot, Zoominfobot, Go-http-client, Node/simplecrawler, CazoodleBot, dotbot/1.0, Gigabot, Barkrowler, BLEXBot, magpie-crawler" has no allow or disallow rules. You must provide one of either.",
        "Disallow rule "invalid/" must start with a \`/\` or be a \`*\`.",
        "Disallow rule "-also-invalid" must start with a \`/\` or be a \`*\`.",
      ]
    `)
  })

  it('content-usage validation', () => {
    const { errors } = validateRobots({
      errors: [],
      sitemaps: [],
      groups: [
        {
          allow: ['/'],
          comment: [],
          disallow: [],
          userAgent: ['*'],
          contentUsage: [
            'ai-use=y',
            '/public/ train-ai=y',
            'invalid-preference',
            'invalid-path train-ai=n',
            '',
            'invalid-cat=y',
            'train-ai=maybe',
            'constructor=y',
          ],
        },
      ],
    })
    expect(errors).toMatchInlineSnapshot(`
      [
        "Content-Usage rule "invalid-preference" must contain a preference assignment (e.g., "train-ai=n").",
        "Content-Usage path "invalid-path" must start with a \`/\`.",
        "Content-Usage rule cannot be empty.",
        "Content-Usage category "invalid-cat" is invalid. Valid categories: train-ai, ai-use, search.",
        "Content-Usage value "maybe" for "train-ai" is invalid. Valid values: y, n.",
        "Content-Usage category "constructor" is invalid. Valid categories: train-ai, ai-use, search.",
      ]
    `)
  })

  // https://datatracker.ietf.org/doc/draft-ietf-aipref-vocab/08/
  it('content-usage accepts the aipref vocabulary', () => {
    const { errors, warnings } = validateRobots({
      errors: [],
      warnings: [],
      sitemaps: [],
      groups: [
        {
          allow: ['/'],
          comment: [],
          disallow: [],
          userAgent: ['*'],
          contentUsage: [
            'ai-use=n, train-ai=n',
            '/docs/ search=y',
          ],
        },
      ],
    })
    expect(errors).toEqual([])
    expect(warnings).toEqual([])
  })

  it('content-usage warns on removed categories', () => {
    const { errors, warnings } = validateRobots({
      errors: [],
      warnings: [],
      sitemaps: [],
      groups: [
        {
          allow: ['/'],
          comment: [],
          disallow: [],
          userAgent: ['*'],
          contentUsage: [
            'bots=y, train-ai=n',
            '/blog/ ai-output=n',
          ],
        },
      ],
    })
    expect(errors).toEqual([])
    expect(warnings).toMatchInlineSnapshot(`
      [
        "Content-Usage category "bots" is no longer in the IETF vocabulary. Crawlers ignore it. Valid categories: train-ai, ai-use, search.",
        "Content-Usage category "ai-output" is no longer in the IETF vocabulary. Crawlers ignore it. Use "ai-use" instead.",
      ]
    `)
  })

  it('content-signal validation', () => {
    const { errors } = validateRobots({
      errors: [],
      sitemaps: [],
      groups: [
        {
          allow: ['/'],
          comment: [],
          disallow: [],
          userAgent: ['*'],
          contentSignal: [
            'ai-train=no',
            '/public/ search=yes, ai-input=yes',
            'invalid-preference',
            'invalid-path ai-train=no',
            '',
            'invalid-cat=yes',
            'ai-train=maybe',
          ],
        },
      ],
    })
    expect(errors).toMatchInlineSnapshot(`
      [
        "Content-Signal rule "invalid-preference" must contain a preference assignment (e.g., "ai-train=no").",
        "Content-Signal path "invalid-path" must start with a \`/\`.",
        "Content-Signal rule cannot be empty.",
        "Content-Signal category "invalid-cat" is invalid. Valid categories: search, ai-input, ai-train.",
        "Content-Signal value "maybe" for "ai-train" is invalid. Valid values: yes, no.",
      ]
    `)
  })

  it('content-usage with comma-separated values and spaces', () => {
    // Regression test: "search=y, train-ai=y" should not be treated as path-based
    const { errors } = validateRobots({
      errors: [],
      sitemaps: [],
      groups: [
        {
          allow: ['/'],
          comment: [],
          disallow: [],
          userAgent: ['*'],
          contentUsage: [
            'search=y, train-ai=y', // space after comma - should be valid
            'search=y,train-ai=n', // no space - should be valid
            'ai-use=y, train-ai=n, search=y', // multiple with spaces
          ],
        },
      ],
    })
    expect(errors).toEqual([])
  })

  it('content-signal with comma-separated values and spaces', () => {
    // Regression test: "search=yes, ai-train=no" should not be treated as path-based
    const { errors } = validateRobots({
      errors: [],
      sitemaps: [],
      groups: [
        {
          allow: ['/'],
          comment: [],
          disallow: [],
          userAgent: ['*'],
          contentSignal: [
            'search=yes, ai-train=no', // space after comma - should be valid
            'search=yes,ai-input=no', // no space - should be valid
            'search=yes, ai-input=no, ai-train=yes', // multiple with spaces
          ],
        },
      ],
    })
    expect(errors).toEqual([])
  })
})
