import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

process.env.NODE_ENV = 'production'

await setup({
  rootDir: resolve('../fixtures/basic'),
  build: true,
  nuxtConfig: {
    hooks: {
      'pages:extend': (pages) => {
        pages.push({
          name: 'catch-all',
          path: '/:pathMatch(.*)*',
          file: resolve('../fixtures/basic/pages/index.vue'),
        })
      },
    },
    robots: {
      groups: [
        {
          userAgent: ['Googlebot'],
          disallow: ['/googlebot-only'],
        },
        {
          userAgent: ['*'],
          disallow: ['/a', '/blog/', '/秘密'],
        },
        // a second * group, to be combined with the first
        {
          userAgent: ['*'],
          allow: ['/a/b', '/blog/中文'],
        },
      ],
    },
  },
})

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
const INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
const NOINDEX = 'noindex, nofollow'

async function robotsHeader(path: string, userAgent?: string) {
  return (await fetch(path, userAgent
    ? {
        headers: { 'User-Agent': userAgent },
      }
    : {})).headers.get('x-robots-tag')
}

describe('robots.txt group resolution', () => {
  // RFC 9309 2.2.1: a crawler with its own group does not read the * groups
  it('applies only the own group to a crawler a group names', async () => {
    expect(await robotsHeader('/a', GOOGLEBOT)).toBe(INDEX)
    expect(await robotsHeader('/a/b', GOOGLEBOT)).toBe(INDEX)
    expect(await robotsHeader('/googlebot-only', GOOGLEBOT)).toBe(NOINDEX)
  })
  it('applies the * groups to everyone else', async () => {
    expect(await robotsHeader('/a')).toBe(NOINDEX)
    expect(await robotsHeader('/googlebot-only')).toBe(INDEX)
  })
  // RFC 9309 2.2.1: groups for the same agent are combined before the longest match is picked
  it('combines the * groups before picking the longest match', async () => {
    expect(await robotsHeader('/a/b')).toBe(INDEX)
    expect(await robotsHeader('/a/c')).toBe(NOINDEX)
  })
})

// RFC 9309 2.2.2: non-ASCII rules are compared percent-encoded, which is how requests arrive.
describe('robots.txt non-ASCII paths', () => {
  it('matches a UTF-8 allow rule against the encoded request path', async () => {
    expect(await robotsHeader('/blog/%E4%B8%AD%E6%96%87')).toBe(INDEX)
    expect(await robotsHeader('/blog/%e4%b8%ad%e6%96%87')).toBe(INDEX)
    expect(await robotsHeader('/blog/other')).toBe(NOINDEX)
  })
  it('matches a UTF-8 disallow rule against the encoded request path', async () => {
    expect(await robotsHeader('/%E7%A7%98%E5%AF%86')).toBe(NOINDEX)
    expect(await robotsHeader('/%E7%A7%98%E5%AF%86/page')).toBe(NOINDEX)
  })
})
