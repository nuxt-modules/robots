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
      blockAiBots: true,
      groups: [
        {
          userAgent: 'GPTBot',
          disallow: ['/'],
        },
      ],
    },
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
    vary: res.headers.get('vary') || '',
    cacheControl: res.headers.get('cache-control'),
  }
}

describe('page robots rules by default', () => {
  it('still blocks the named crawler in robots.txt', async () => {
    expect(await (await fetch('/robots.txt')).text()).toMatch(/User-agent: GPTBot[\s\S]*?Disallow: \/\n/)
  })

  for (const path of ['/', '/hidden-route-rules']) {
    it(`gives every crawler the * rule on ${path}`, async () => {
      const gptbot = await request(path, GPTBOT)
      const googlebot = await request(path, GOOGLEBOT)
      expect(gptbot.meta).toMatch(/^index, follow/)
      expect(gptbot.header).toMatch(/^index, follow/)
      expect(gptbot.meta).toBe(googlebot.meta)
      expect(gptbot.header).toBe(googlebot.header)
      expect(gptbot.vary.toLowerCase()).not.toContain('user-agent')
      expect(googlebot.vary.toLowerCase()).not.toContain('user-agent')
    })
  }

  it('still caches the page', async () => {
    const { cacheControl } = await request('/hidden-route-rules', GOOGLEBOT)
    expect(cacheControl).toContain('s-maxage=60')
  })
})
