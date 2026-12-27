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

describe('header disabled with meta overrides and runtime errors', () => {
  it.each([
    ['/seo-meta-noindex', 200],
    ['/does-not-exist', 404],
    ['/throw-500', 500],
    ['/api/boom', 500],
  ])('omits X-Robots-Tag on %s (%i) when header is false', async (path, status) => {
    const response = await fetch(path)
    expect(response.status).toBe(status)
    expect(response.headers.get('x-robots-tag')).toBeNull()
  })
})
