import { request } from 'node:http'
import { createResolver } from '@nuxt/kit'
import { fetch, setup, url } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

await setup({
  rootDir: resolve('../fixtures/header-meta-sync'),
  build: true,
  dev: false,
})

function rawHeaderLines(path: string, name: string): Promise<string[]> {
  return new Promise((resolvePromise, reject) => {
    request(url(path), (res) => {
      const values: string[] = []
      for (let i = 0; i + 1 < res.rawHeaders.length; i += 2) {
        if (res.rawHeaders[i]!.toLowerCase() === name.toLowerCase())
          values.push(res.rawHeaders[i + 1]!)
      }
      res.resume()
      res.on('end', () => resolvePromise(values))
    }).on('error', reject).end()
  })
}

describe('header and meta robots reconciliation', () => {
  it('keeps normal indexable pages aligned', async () => {
    const response = await fetch('/')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
    expect(await response.text()).toContain('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">')
  })

  it('tightens X-Robots-Tag when useSeoMeta sets noindex and strips permissive defaults', async () => {
    const response = await fetch('/seo-meta-noindex')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex')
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

  it('preserves configured route restrictions when a page sets a noindex header and noindex meta', async () => {
    const response = await fetch('/override-noindex-header')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, noarchive, nofollow')
    expect(await response.text()).toContain('<meta name="robots" content="noindex">')
  })

  it('emits separate X-Robots-Tag header lines when crawler-scoped rules exist', async () => {
    const headers = await rawHeaderLines('/scoped-header-noindex', 'x-robots-tag')
    expect(headers).toEqual(['noindex', 'googlebot: noarchive'])
  })

  it('updates X-Robots-Tag when useHead sets none', async () => {
    const response = await fetch('/head-none')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('none')
    expect(await response.text()).toContain('<meta name="robots" content="none">')
  })

  it('normalizes Unicode whitespace in robots meta before writing X-Robots-Tag', async () => {
    const response = await fetch('/unicode-space')
    expect(response.status).toBe(200)
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow')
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
})
