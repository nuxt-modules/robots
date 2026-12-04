import { afterEach, describe, expect, it, vi } from 'vitest'
import handler from '../../src/runtime/server/routes/__robots__/debug-production'

vi.mock('nuxt/server', () => ({
  defineEventHandler: (fn: any) => fn,
  getQuery: (e: any) => e.query,
}))
vi.mock('@nuxtjs/robots/util', async () => await vi.importActual('../../src/util'))

async function check(robotsTxt: string) {
  vi.stubGlobal('fetch', async () => new Response(robotsTxt))
  const query = { url: 'https://example.com' }
  return await (handler as any)({ query })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('debug-production indexable check', () => {
  it.each([
    'User-agent: *\nDisallow: /',
    'User-agent: *\nDisallow: /*',
    'User-agent: *\nDisallow: /\nAllow: /blog',
  ])('flags a blocked site root: %j', async (txt) => {
    const result = await check(txt)
    expect(result.indexable).toBe(false)
    expect(result.hints[0]).toContain('robots.txt blocks all crawlers')
  })
  it.each([
    'User-agent: *\nDisallow: /\nAllow: /',
    'User-agent: *\nDisallow: /admin',
    'User-agent: Googlebot\nDisallow: /',
    'User-agent: *\nDisallow: /*\n\nUser-agent: *\nAllow: /*',
    'User-agent: *\nDisallow: /$',
  ])('keeps a crawlable site root indexable: %j', async (txt) => {
    const result = await check(txt)
    expect(result.indexable).toBe(true)
    expect(result.hints).toEqual([])
  })
})
