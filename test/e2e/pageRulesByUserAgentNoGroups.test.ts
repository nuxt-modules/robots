import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/basic'),
  build: true,
  server: true,
  nuxtConfig: {
    robots: {
      disallow: ['/admin'],
      pageRulesByUserAgent: true,
    },
    routeRules: {
      '/hidden-route-rules': { swr: 60 },
    },
  },
})

describe('pageRulesByUserAgent without named groups', () => {
  it('does not vary the response by user agent, so the cache still serves it', async () => {
    const res = await fetch('/hidden-route-rules', {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
    })
    expect(res.headers.get('vary')?.toLowerCase() || '').not.toContain('user-agent')
    expect(res.headers.get('cache-control')).toContain('s-maxage=60')
  })
})
