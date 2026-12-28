import { createResolver } from '@nuxt/kit'
import { fetch, setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/error-status-noindex'),
  build: true,
  dev: false,
})

describe('runtime 4xx and 5xx error responses', () => {
  it('keeps normal indexable pages aligned', async () => {
    const response = await fetch('/')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await response.text()).toContain('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">')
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

  it('emits robotsDisabledValue on unhandled API Error responses', async () => {
    const response = await fetch('/api/unhandled')
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })

  it('does not add noindex when a handler captures an error and returns 200', async () => {
    const response = await fetch('/api/recovered')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBeNull()
  })

  it('emits robotsDisabledValue when a handler returns a Web Response with status >= 400', async () => {
    const response = await fetch('/api/web-404')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })

  it('enforces robotsDisabledValue meta on /api* pages that set status 404 and useRobotsRule(true)', async () => {
    const response = await fetch('/apiary')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('preserves non-conflicting crawler directives like noai on 404 responses', async () => {
    const response = await fetch('/noai-404')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow, noai')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow, noai">')
  })
})
