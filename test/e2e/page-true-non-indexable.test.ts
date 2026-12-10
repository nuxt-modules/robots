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
  },
})
describe('page rules on a staging site', () => {
  it.each(['/', '/directives', '/custom'])('keeps the globally disabled header and meta at %s', async (path) => {
    const response = await fetch(path)
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })
  it('keeps page rules when previewing production', async () => {
    const response = await fetch('/directives?mockProductionEnv=true')
    expect(response.headers.get('x-robots-tag')).toBe('noai')
    expect(await response.text()).toContain('<meta name="robots" content="noai">')
  })
  it('keeps the disabled rule when the preview flag is false', async () => {
    const response = await fetch('/directives?mockProductionEnv=false')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })
  it('keeps the disabled header without a page rule when the preview flag is false', async () => {
    const response = await fetch('/null?mockProductionEnv=false')
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })
})
