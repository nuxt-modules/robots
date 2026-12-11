import { existsSync } from 'node:fs'
import { resolve as pathResolve } from 'node:path'
import { createResolver } from '@nuxt/kit'
import { fetch, setup, useTestContext } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

describe('files emitted', async () => {
  await setup({
    rootDir: resolve('../fixtures/public-robots-txt'),
    build: true,
    nuxtConfig: {
      // the page decision test reads the robots.txt rule for one crawler
      robots: { pageRulesByUserAgent: true },
    },
  })

  it('should not emit _robots.txt', () => {
    const ctx = useTestContext()
    // Check where Nitro is outputting
    const nitroOutputDir = ctx.nuxt!.options.nitro.output?.dir || pathResolve(ctx.nuxt!.options.rootDir, '.output')
    const publicOutputDir = pathResolve(nitroOutputDir, 'public')

    expect(existsSync(publicOutputDir), `Public output dir should exist at ${publicOutputDir}`).toBe(true)

    const underscoreRobots = pathResolve(publicOutputDir, '_robots.txt')
    expect(existsSync(underscoreRobots), '_robots.txt should NOT exist in output').toBe(false)
  })

  it('keeps records Robots does not interpret, such as Crawl-delay', async () => {
    const robotsTxt = await (await fetch('/robots.txt')).text()
    expect(robotsTxt).toContain('Disallow: /test$')
    expect(robotsTxt).toContain('User-agent: bingbot\nCrawl-delay: 5\nDisallow: /x')
  })

  it('keeps AI preference lines under their user-agent line', async () => {
    const robotsTxt = await (await fetch('/robots.txt')).text()
    expect(robotsTxt).toContain('User-agent: GPTBot\nContent-Usage: train-ai=n\nUser-agent: CCBot\nDisallow: /private\n')
    // a group with only AI preference lines is kept, and no other group follows it
    expect(robotsTxt).toMatch(/User-agent: ClaudeBot\nDisallow: \/test\$\nContent-Signal: ai-train=no\n(?!User-agent)/)
  })

  it('serves the "*" rules to an agent whose group has only AI preference lines', async () => {
    const robotsTxt = await (await fetch('/robots.txt')).text()
    expect(robotsTxt).toContain('User-agent: ClaudeBot\nDisallow: /test$\n')
    // the page decision agrees with the served robots.txt
    const page = await fetch('/test', {
      headers: { 'User-Agent': 'ClaudeBot/1.0' },
    })
    expect(page.headers.get('x-robots-tag')).toContain('noindex')
  })
})
