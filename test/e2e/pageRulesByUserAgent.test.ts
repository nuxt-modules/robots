import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/basic'),
  build: true,
  server: true,
  nuxtConfig: {
    robots: { blockAiBots: true, pageRulesByUserAgent: true },
    routeRules: {
      '/hidden-route-rules': { swr: 60 },
    },
  },
})

const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)'
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

async function request(path: string, userAgent: string) {
  const res = await fetch(path, {
    headers: { 'user-agent': userAgent },
  })
  const html = await res.text()
  return {
    meta: html.match(/<meta name="robots" content="([^"]*)"/)?.[1],
    header: res.headers.get('x-robots-tag'),
    vary: res.headers.get('vary'),
  }
}

describe('pageRulesByUserAgent', () => {
  it('keeps crawler-specific rules out of the cached HTML', async () => {
    const gptbot = await request('/hidden-route-rules', GPTBOT)
    const googlebot = await request('/hidden-route-rules', GOOGLEBOT)
    // the cached HTML carries the rule of the crawlers robots.txt allows
    expect(gptbot.meta).toMatch(/^index, follow/)
    expect(googlebot.meta).toMatch(/^index, follow/)
    // the header is set for each request, after the cache
    expect(gptbot.header).toBe('noindex, nofollow')
    expect(googlebot.header).toMatch(/^index, follow/)
  })

  it('keeps the crawler rule in the meta tag of an uncached page', async () => {
    const gptbot = await request('/', GPTBOT)
    const googlebot = await request('/', GOOGLEBOT)
    expect(gptbot.meta).toBe('noindex, nofollow')
    expect(googlebot.meta).toMatch(/^index, follow/)
  })

  it('sends Vary: User-Agent to every user agent', async () => {
    for (const path of ['/', '/hidden-route-rules']) {
      for (const userAgent of [GPTBOT, GOOGLEBOT, 'Mozilla/5.0']) {
        const { vary } = await request(path, userAgent)
        expect(vary).toBe('User-Agent')
      }
    }
  })

  it('still caches the page', async () => {
    const res = await fetch('/hidden-route-rules', {
      headers: { 'user-agent': GOOGLEBOT },
    })
    expect(res.headers.get('cache-control')).toContain('s-maxage=60')
  })

  it('does not vary robots.txt', async () => {
    const res = await fetch('/robots.txt', {
      headers: { 'user-agent': GPTBOT },
    })
    expect(res.headers.get('vary')?.toLowerCase() || '').not.toContain('user-agent')
  })
})
