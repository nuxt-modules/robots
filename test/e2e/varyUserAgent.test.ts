import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/basic'),
  build: true,
  server: true,
  nuxtConfig: {
    robots: { blockAiBots: true },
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

describe('robots rules that depend on the user agent', () => {
  it('does not serve a cached GPTBot noindex to Googlebot', async () => {
    const gptbot = await request('/hidden-route-rules', GPTBOT)
    const googlebot = await request('/hidden-route-rules', GOOGLEBOT)
    expect(gptbot.meta).toBe('noindex, nofollow')
    expect(gptbot.header).toBe('noindex, nofollow')
    expect(googlebot.meta).toMatch(/^index, follow/)
    expect(googlebot.header).toMatch(/^index, follow/)
  })

  it('sends Vary: User-Agent to every user agent', async () => {
    for (const userAgent of [GPTBOT, GOOGLEBOT, 'Mozilla/5.0']) {
      const { vary } = await request('/hidden-route-rules', userAgent)
      expect(vary?.toLowerCase()).toContain('user-agent')
    }
  })

  it('does not vary robots.txt', async () => {
    const res = await fetch('/robots.txt', {
      headers: { 'user-agent': GPTBOT },
    })
    expect(res.headers.get('vary')?.toLowerCase() || '').not.toContain('user-agent')
  })
})
