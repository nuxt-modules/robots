import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/error-status-noindex'),
  build: true,
  dev: false,
  nuxtConfig: {
    site: {
      url: 'https://staging.example.com',
      indexable: false,
    },
  },
})

describe('non-indexable staging site runtime errors', () => {
  it('keeps noindex on 500 HTML error pages on a non-indexable site', async () => {
    const response = await fetch('/throw-500', {
      headers: { Accept: 'text/html' },
    })
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('keeps noindex on 500 API error responses on a non-indexable site', async () => {
    const response = await fetch('/api/boom')
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })
})
