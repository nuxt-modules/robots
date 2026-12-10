import { describe, expect, it, vi } from 'vitest'
import { resolveRobotsTxtContext } from '../../src/runtime/server/util'

// Mock dependencies
const mockCallHook = vi.fn()
const mockNitroApp = {
  hooks: {
    callHook: mockCallHook,
  },
  _robots: {},
}

vi.mock('#nuxtseo/nitro', () => ({
  useNitroApp: () => mockNitroApp,
  useRuntimeConfig: () => ({
    'public': {},
    'nuxt-robots': {
      groups: [],
      sitemap: [],
    },
  }),
}))

// Mock @nuxtjs/robots/util to use the source file
vi.mock('@nuxtjs/robots/util', async () => {
  return await vi.importActual('../../src/util')
})

// Mock useRuntimeConfigNuxtRobots
vi.mock('../../src/runtime/server/composables/useRuntimeConfigNuxtRobots', () => ({
  useRuntimeConfigNuxtRobots: () => ({
    groups: [],
    sitemap: [],
  }),
}))

describe('resolveRobotsTxtContext', () => {
  it('should normalize groups added via robots:config hook', async () => {
    // Setup hook to add a group without _indexable
    mockCallHook.mockImplementation(async (name, ctx) => {
      if (name === 'robots:config') {
        ctx.groups.push({
          userAgent: ['*'],
          disallow: ['/_cwa/*'],
          allow: [],
          comment: ['Block all from operational endpoints'],
        })
      }
    })

    const ctx = await resolveRobotsTxtContext(undefined)

    // Check if the group was added
    expect(ctx.groups.length).toBe(1)

    // Check if it was normalized
    expect(ctx.groups[0]._normalized).toBe(true)
    expect(ctx.groups[0]._indexable).toBeDefined()
    // Since disallow includes '/_cwa/*', and not '/', _indexable should be true
    expect(ctx.groups[0]._indexable).toBe(true)
    expect(ctx.groups[0]._rules).toBeDefined()
  })
})

it('keeps request-specific hook groups off the global context', async () => {
  const baseline = {
    groups: [
      {
        userAgent: ['*'],
        disallow: [],
        allow: [],
      },
    ],
    sitemaps: [],
  }
    ;(mockNitroApp._robots as any).ctx = baseline
  mockCallHook.mockImplementation(async (_name, ctx) => {
    ctx.groups.push({
      userAgent: ['*'],
      disallow: ['/'],
    })
  })
  const event = { context: {} } as any
  const result = await resolveRobotsTxtContext(event)
  expect(result.groups[0].disallow).toEqual(['/'])
  expect((mockNitroApp._robots as any).ctx).toBe(baseline)
})
