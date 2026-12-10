import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

// An allow-list: block everything, then open the homepage back up.
await setup({
  rootDir: resolve('../fixtures/issue338'),
  dev: false,
  build: true,
  nuxtConfig: {
    robots: {
      groups: [
        {
          userAgent: ['*'],
          disallow: ['/'],
          allow: ['/$'],
        },
      ],
    },
  },
})
describe('page rules on an allow-list robots.txt', () => {
  it('keeps the homepage indexable when it calls useRobotsRule(true)', async () => {
    const response = await fetch('/')
    expect(response.headers.get('x-robots-tag')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await response.text()).toContain('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">')
  })
  it('keeps a blocked path that sets no page rule non-indexable', async () => {
    const response = await fetch('/null')
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })
})
