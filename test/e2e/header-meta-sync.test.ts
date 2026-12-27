import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/header-meta-sync'),
  build: true,
  dev: false,
})

describe('header and meta robots reconciliation', () => {
  it('keeps normal indexable pages aligned', async () => {
    const response = await fetch('/')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await response.text()).toContain('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">')
  })

  it('tightens X-Robots-Tag when useSeoMeta sets noindex while preserving other directives', async () => {
    const response = await fetch('/seo-meta-noindex')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await response.text()).toContain('<meta name="robots" content="noindex">')
  })

  it('preserves route directives like nofollow and noimageindex when meta adds noindex', async () => {
    const response = await fetch('/preserve-directives')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow, noimageindex')
    expect(await response.text()).toContain('<meta name="robots" content="noindex">')
  })

  it('preserves configured route directives when a page sets an indexable header and noindex meta', async () => {
    const response = await fetch('/override-header-noindex')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, noarchive, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex">')
  })

  it('updates X-Robots-Tag when useHead sets none', async () => {
    const response = await fetch('/head-none')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('none, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await response.text()).toContain('<meta name="robots" content="none">')
  })

  it('normalizes Unicode whitespace in robots meta before writing X-Robots-Tag', async () => {
    const response = await fetch('/unicode-space')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
  })

  it('ignores meta-shaped text inside inline scripts in head', async () => {
    const response = await fetch('/inert-script')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
  })

  it('preserves X-Robots-Tag set directly by a Nitro server route handler', async () => {
    const response = await fetch('/custom-handler')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('keeps X-Robots-Tag noindex when page meta sets index on a non-indexable route', async () => {
    const response = await fetch('/locked')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })

  it('keeps useRobotsRule header and meta in sync', async () => {
    const response = await fetch('/composable-rule')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, noarchive')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, noarchive">')
  })

  it('emits robotsDisabledValue on runtime 404 HTML responses', async () => {
    const response = await fetch('/does-not-exist', {
      headers: { Accept: 'text/html' },
    })
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('emits robotsDisabledValue on runtime 404 JSON responses', async () => {
    const response = await fetch('/does-not-exist', {
      headers: { Accept: 'application/json' },
    })
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })

  it('emits robotsDisabledValue on runtime 500 HTML error pages', async () => {
    const response = await fetch('/throw-500', {
      headers: { Accept: 'text/html' },
    })
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('emits robotsDisabledValue when a page sets a 404 response status', async () => {
    const response = await fetch('/status-404')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('enforces robotsDisabledValue meta on a 404 page even when useSeoMeta sets index', async () => {
    const response = await fetch('/status-404-override')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('emits robotsDisabledValue on 500 API error responses', async () => {
    const response = await fetch('/api/boom')
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })
})
