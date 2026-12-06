import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)
await setup({
  rootDir: resolve('../fixtures/issue338'),
  dev: false,
  build: true,
  nuxtConfig: {
    robots: {
      disallow: ['/'],
    },
  },
})
describe('page rules with a wildcard Disallow: /', () => {
  it.each([
    '/',
    '/directives',
    '/custom',
    '/apiary',
    '/?siteIndexable=true',
    '/directives?mockProductionEnv=true',
    '/private/settings?mockProductionEnv',
    '/private/settings?mockProductionEnv=true',
  ])('keeps the disabled header and meta at %s', async (path) => {
    const response = await fetch(path)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })
})
