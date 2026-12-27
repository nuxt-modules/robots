import { createResolver } from '@nuxt/kit'
import { $fetch, fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

process.env.NODE_ENV = 'production'

// An allow-list: block everything, then open the homepage and /public back up.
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
          userAgent: ['*'],
          disallow: ['/'],
          allow: ['/$', '/public'],
        },
      ],
    },
  },
})

async function robotsHeader(path: string) {
  return (await fetch(path)).headers.get('x-robots-tag')
}

describe('allow-list robots.txt', () => {
  it('keeps the allow rules in robots.txt', async () => {
    expect((await $fetch<string>('/robots.txt')).split('\n').map(s => s.trim()).join('\n')).toMatchInlineSnapshot(`
      "# START nuxt-robots (indexable)
      User-agent: *
      Allow: /$
      Allow: /public
      Disallow: /

      # END nuxt-robots"
    `)
  })
  it('indexes the paths the allow rules open up', async () => {
    expect(await robotsHeader('/')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await robotsHeader('/public')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await robotsHeader('/public/page')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
  })
  it('still blocks every other path', async () => {
    expect(await robotsHeader('/other')).toBe('noindex, nofollow')
    expect(await robotsHeader('/hidden-route-rules')).toBe('noindex, nofollow')
  })
})
