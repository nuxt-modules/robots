import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { assertRouteRules } from './test-route-rules.ts'

const portServer = createServer()
portServer.listen(0, '127.0.0.1')
await once(portServer, 'listening')
const port = portServer.address().port
portServer.close()
await once(portServer, 'close')

const origin = `http://127.0.0.1:${port}`
const nitroManifest = JSON.parse(await readFile(new URL('.output/nitro.json', import.meta.url), 'utf8'))
assert.match(nitroManifest.versions.nitro, /^3\./)

const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  cwd: import.meta.dirname,
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
  stdio: 'inherit',
})

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null)
      throw new Error(`Nuxt 5 server exited with code ${server.exitCode}`)
    const response = await fetch(`${origin}/robots.txt`, {
      signal: AbortSignal.timeout(1_000),
    }).catch(() => null)
    if (response?.ok)
      return response
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('Nuxt 5 server did not start')
}

try {
  const robots = await (await waitForServer()).text()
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
  const debug = await fetch(`${origin}/__robots__/debug.json`).then(response => response.json())
  assert.match(debug.robotsTxt, /User-agent: \*/)
  // Meta noindex tightens an indexable X-Robots-Tag on Nitro 3.
  const metaNoindex = await fetch(`${origin}/?meta=noindex`)
  assert.equal(metaNoindex.status, 200)
  assert.equal(metaNoindex.headers.get('x-robots-tag'), 'noindex, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')
  assert.match(await metaNoindex.text(), /<meta name="robots" content="noindex"/)
  // Explicit matching header + meta on an SSR page is preserved on Nitro 3.
  const headerAndMeta = await fetch(`${origin}/?meta=header-and-meta-noindex`)
  assert.equal(headerAndMeta.status, 200)
  assert.equal(headerAndMeta.headers.get('x-robots-tag'), 'noindex')
  assert.match(await headerAndMeta.text(), /<meta name="robots" content="noindex"/)
  // A configured noindex route cannot be weakened to index via header + meta on Nitro 3.
  const privateAttemptIndex = await fetch(`${origin}/private?meta=attempt-index`)
  assert.equal(privateAttemptIndex.status, 200)
  assert.equal(privateAttemptIndex.headers.get('x-robots-tag'), 'noindex, nofollow')
  // Runtime 4xx/5xx responses emit robotsDisabledValue on Nitro 3.
  const status404 = await fetch(`${origin}/?meta=status404`)
  assert.equal(status404.status, 404)
  assert.equal(status404.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.match(await status404.text(), /<meta name="robots" content="noindex, nofollow"/)
  const boom = await fetch(`${origin}/api/boom`)
  assert.equal(boom.status, 500)
  assert.equal(boom.headers.get('x-robots-tag'), 'noindex, nofollow')
}
finally {
  server.kill()
  if (server.exitCode === null)
    await once(server, 'exit')
}
