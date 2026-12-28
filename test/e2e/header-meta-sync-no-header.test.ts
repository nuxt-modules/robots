import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/header-meta-sync'),
  build: true,
  dev: false,
  nuxtConfig: {
    robots: {
      header: false,
    },
  },
})

describe('header disabled with meta overrides', () => {
  it('omits X-Robots-Tag when header is false even if page meta sets noindex', async () => {
    const response = await fetch('/seo-meta-noindex')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBeNull()
  })
})
