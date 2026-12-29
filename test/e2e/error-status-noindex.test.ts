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

  it.each([
    ['/status-404', 404],
    ['/status-410', 410],
    ['/status-451', 451],
  ])('emits robotsDisabledValue on %s (%i)', async (path, status) => {
    const response = await fetch(path)
    expect(response.status).toBe(status)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('enforces robotsDisabledValue meta on a 404 page even when useSeoMeta sets index', async () => {
    const response = await fetch('/status-404-override')
    expect(response.status).toBe(404)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('strips X-Robots-Tag and omits robots meta on runtime 500 HTML error pages', async () => {
    const response = await fetch('/throw-500', {
      headers: { Accept: 'text/html' },
    })
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBeNull()
    expect(await response.text()).not.toContain('name="robots"')
  })

  it('strips X-Robots-Tag and omits robots meta on 429 responses', async () => {
    const response = await fetch('/status-429')
    expect(response.status).toBe(429)
    expect(response.headers.get('x-robots-tag')).toBeNull()
    expect(await response.text()).not.toContain('name="robots"')
  })

  it('strips X-Robots-Tag on 500 API error responses', async () => {
    const response = await fetch('/api/boom')
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBeNull()
  })

  it('strips X-Robots-Tag on unhandled API Error responses', async () => {
    const response = await fetch('/api/unhandled')
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBeNull()
  })

  it('keeps noindex on 500 responses when the route is explicitly non-indexable', async () => {
    const response = await fetch('/locked-500')
    expect(response.status).toBe(500)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex, nofollow">')
  })

  it('does not add noindex when a handler captures an error and returns 200', async () => {
    const response = await fetch('/api/recovered')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBeNull()
  })

  it('emits robotsDisabledValue for Web Response 404 and 410 statuses', async () => {
    for (const [path, status] of [
      ['/api/web-404', 404],
      ['/api/web-410', 410],
    ] as const) {
      const response = await fetch(path)
      expect(response.status).toBe(status)
      expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    }
  })

  it('strips indexable X-Robots-Tag for Web Response 503 statuses', async () => {
    const response = await fetch('/api/web-503')
    expect(response.status).toBe(503)
    expect(response.headers.get('x-robots-tag')).toBeNull()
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
