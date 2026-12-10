import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createResolver } from '@nuxt/kit'
import { setup } from '@nuxt/test-utils'
import { describe, expect, it } from 'vitest'

const { resolve } = createResolver(import.meta.url)

// The module moves files inside the fixture, so build from a fresh copy in a gitignored dir.
const rootDir = resolve('../fixtures/.tmp/public-robots-txt-conflict')
const publicRobotsTxt = 'User-agent: *\nDisallow: /from-robots-txt\n'
const existingUnderscoreRobotsTxt = 'User-agent: *\nDisallow: /from-underscore-robots-txt\n'

rmSync(rootDir, { recursive: true, force: true })
mkdirSync(resolve(rootDir, 'public'), { recursive: true })
writeFileSync(resolve(rootDir, 'app.vue'), '<template><div>hello</div></template>\n')
writeFileSync(resolve(rootDir, 'nuxt.config.ts'), 'export default defineNuxtConfig({ modules: [\'@nuxtjs/robots\'] })\n')
writeFileSync(resolve(rootDir, 'public/robots.txt'), publicRobotsTxt)
writeFileSync(resolve(rootDir, 'public/_robots.txt'), existingUnderscoreRobotsTxt)

await setup({
  rootDir,
  build: true,
  server: false,
})

describe('public/robots.txt with an existing public/_robots.txt', () => {
  it('keeps the existing public/_robots.txt', () => {
    expect(readFileSync(resolve(rootDir, 'public/_robots.txt'), 'utf-8')).toBe(existingUnderscoreRobotsTxt)
  })

  it('keeps public/robots.txt', () => {
    expect(readFileSync(resolve(rootDir, 'public/robots.txt'), 'utf-8')).toBe(publicRobotsTxt)
  })
})
