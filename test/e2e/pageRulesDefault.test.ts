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
          userAgent: '*',
          disallow: ['/hidden-route-rules', '/bot-detection'],
        },
        {
          userAgent: 'Googlebot',
          allow: ['/hidden-route-rules'],
          disallow: ['/bot-detection'],
        },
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
const BROWSER = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'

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

  // `/hidden-route-rules` is cached, `*` blocks it and the Googlebot group allows it
  for (const path of ['/', '/hidden-route-rules']) {
    it(`gives every crawler index on ${path}, which a group allows`, async () => {
      for (const userAgent of [GPTBOT, GOOGLEBOT, BROWSER]) {
        const { meta, header, vary } = await request(path, userAgent)
        expect(meta).toMatch(/^index, follow/)
        expect(header).toMatch(/^index, follow/)
        expect(vary.toLowerCase()).not.toContain('user-agent')
      }
    })
  }

  it('gives every crawler noindex on a path that every group blocks', async () => {
    for (const userAgent of [GPTBOT, GOOGLEBOT, BROWSER]) {
      const { meta, header, vary } = await request('/bot-detection', userAgent)
      expect(meta).toBe('noindex, nofollow')
      expect(header).toBe('noindex, nofollow')
      expect(vary.toLowerCase()).not.toContain('user-agent')
    }
  })

  it('still caches the page', async () => {
    const { cacheControl } = await request('/hidden-route-rules', GOOGLEBOT)
    expect(cacheControl).toContain('s-maxage=60')
  })
})
