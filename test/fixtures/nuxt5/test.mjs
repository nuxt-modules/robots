import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { assertRouteRules } from './test-route-rules.ts'

const nitroManifest = JSON.parse(await readFile(new URL('.output/nitro.json', import.meta.url), 'utf8'))
assert.match(nitroManifest.versions.nitro, /^3\./)

async function freePort() {
  const portServer = createServer()
  portServer.listen(0, '127.0.0.1')
  await once(portServer, 'listening')
  const port = portServer.address().port
  portServer.close()
  await once(portServer, 'close')
  return port
}

async function startServer(env = {}) {
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    cwd: import.meta.dirname,
    env: { ...process.env, ...env, HOST: '127.0.0.1', PORT: String(port) },
    stdio: 'inherit',
  })
  const stop = async () => {
    server.kill()
    if (server.exitCode === null)
      await once(server, 'exit')
  }
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null)
      throw new Error(`Nuxt 5 server exited with code ${server.exitCode}`)
    const response = await fetch(`${origin}/robots.txt`, {
      signal: AbortSignal.timeout(1_000),
    }).catch(() => null)
    if (response?.ok)
      return { origin, robots: await response.text(), stop }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  await stop()
  throw new Error('Nuxt 5 server did not start')
}

const ENABLED_RULE = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'

// GPTBot and Googlebot request the cached `/swr` route at the same time
async function fetchSwrAsCrawlers(origin) {
  const fetchSwr = userAgent => fetch(`${origin}/swr`, { headers: { 'user-agent': userAgent } })
  const responses = await Promise.all([
    fetchSwr('Mozilla/5.0 (compatible; GPTBot/1.1; +https://openai.com/gptbot)'),
    fetchSwr('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'),
  ])
  return Promise.all(responses.map(async response => ({
    html: await response.text(),
    header: response.headers.get('x-robots-tag'),
    vary: response.headers.get('vary'),
  })))
}

const { origin, robots, stop } = await startServer()
try {
  await assertRouteRules(origin)
  assert.match(robots, /User-agent: \*/)
  const response = await fetch(origin, { headers: { 'user-agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' } })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(response.headers.get('content-signal'), 'ai-train=no, search=yes')
  const explicitPolicy = await fetch(`${origin}/explicit-header`)
  assert.equal(explicitPolicy.headers.get('content-signal'), 'search=no')
  const html = await response.text()
  assert.match(html, /<meta name="robots" content="noindex, nofollow"/)
  assert.match(html, /noindex, nofollow:true/)
  const context = await fetch(`${origin}/api/compat`).then(response => response.json())
  assert.deepEqual(context.normalisedRouteRule, { allow: false })
  assert.equal(context.routeRule.robots, false)
  assert.equal(context.robots.indexable, false)
  assert.equal(context.explicitHeader.rule, 'noindex, noarchive')
  const debugPath = await fetch(`${origin}/__robots__/debug-path.json?path=/private`).then(response => response.json())
  assert.equal(debugPath.path, '/private')
  assert.equal(debugPath.indexable, false)
  // by default, the `*` groups decide the page rule for every crawler
  for (const crawler of await fetchSwrAsCrawlers(origin)) {
    assert.match(crawler.html, /<meta name="robots" content="index, follow/)
    assert.equal(crawler.header, ENABLED_RULE)
    assert.equal(crawler.vary, null)
  }
  const debug = await fetch(`${origin}/__robots__/debug.json`).then(response => response.json())
  assert.match(debug.robotsTxt, /User-agent: \*/)
}
finally {
  await stop()
}

// `pageRulesByUserAgent`: the cached HTML keeps crawler rules out, and the header carries them
const optIn = await startServer({ NUXT_NUXT_ROBOTS_PAGE_RULES_BY_USER_AGENT: 'true' })
try {
  const [gptbot, googlebot] = await fetchSwrAsCrawlers(optIn.origin)
  assert.match(gptbot.html, /<meta name="robots" content="index, follow/)
  assert.match(googlebot.html, /<meta name="robots" content="index, follow/)
  assert.equal(gptbot.header, 'noindex, nofollow')
  assert.equal(googlebot.header, ENABLED_RULE)
  assert.equal(gptbot.vary, 'User-Agent')
  assert.equal(googlebot.vary, 'User-Agent')
}
finally {
  await optIn.stop()
}
