import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)
await setup({
  rootDir: resolve('../fixtures/issue338'),
  dev: false,
  build: true,
  nuxtConfig: {
    site: { env: 'staging' },
    robots: { debug: false },
  },
})
describe('production preview on a staging site without debug', () => {
  it.each([
    '/null?mockProductionEnv=true',
    '/null?mockProductionEnv',
    '/directives?mockProductionEnv=true',
    '/apiary?mockProductionEnv=true',
  ])('ignores the preview flag at %s', async (path) => {
    const response = await fetch(path)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })
})
