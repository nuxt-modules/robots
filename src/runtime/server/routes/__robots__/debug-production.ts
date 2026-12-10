import { matchPathToRule, normalizeGroup, parseRobotsTxt, validateRobots } from '@nuxtjs/robots/util'
import { defineEventHandler, getQuery } from 'nuxt/server'

export interface ProductionDebugResponse {
  url: string
  robotsTxt: string
  indexable: boolean
  hints: string[]
  validation: {
    errors: string[]
    warnings: string[]
    groups: number
    sitemaps: string[]
  }
  hasRemoteDebug: boolean
  error?: string
}

function errorResponse(url: string, error: string): ProductionDebugResponse {
  return {
    url,
    robotsTxt: '',
    indexable: false,
    hints: [],
    validation: {
      errors: [],
      warnings: [],
      groups: 0,
      sitemaps: [],
    },
    hasRemoteDebug: false,
    error,
  }
}

export default defineEventHandler(async (e): Promise<ProductionDebugResponse> => {
  const { url, mode } = getQuery(e) as { url?: string, mode?: string }
  if (!url || typeof url !== 'string')
    return errorResponse('', 'Missing url query parameter')

  const baseUrl = url.replace(/\/$/, '')

  // Try fetching the full debug endpoint from production (requires debug: true)
  if (mode === 'debug') {
    const debugUrl = `${baseUrl}/__robots__/debug.json`
    const response = await fetch(debugUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    }).catch(() => {
      // Production sites may disable the debug route; robots.txt remains the fallback.
      return null
    })
    if (response?.ok) {
      const json = await response.json().catch(() => {
        // Invalid debug payloads fall through to the public robots.txt endpoint.
        return null
      })
      if (json?.robotsTxt) {
        return {
          ...json,
          url: baseUrl,
          hasRemoteDebug: true,
        }
      }
    }
    // Fall through to robots.txt fetch
  }

  // Fetch and validate the production robots.txt directly (always public)
  const robotsUrl = `${baseUrl}/robots.txt`
  const response = await fetch(robotsUrl, {
    headers: { Accept: 'text/plain' },
    signal: AbortSignal.timeout(15000),
  }).catch((err: Error) => err)

  if (response instanceof Error)
    return errorResponse(baseUrl, `Failed to fetch robots.txt: ${response.message}`)

  if (!response.ok)
    return errorResponse(baseUrl, `HTTP ${response.status}: ${response.statusText}`)

  const robotsTxt = await response.text()
  const parsed = validateRobots(parseRobotsTxt(robotsTxt))

  // Wildcard groups combine into one rule set (RFC 9309). The site counts as blocked when
  // a rule covering every path (`/`, `/*`) wins for the root, not for root-only rules like `/$`.
  const wildcardRules = parsed.groups
    .filter(group => group.userAgent.includes('*'))
    .flatMap(group => normalizeGroup(group)._rules || [])
  const rootRule = matchPathToRule('/', wildcardRules)
  const blockingRule = rootRule && !rootRule.allow && rootRule.pattern.replace(/\*+$/, '') === '/'
    ? rootRule.pattern
    : undefined

  return {
    url: baseUrl,
    robotsTxt,
    indexable: !blockingRule,
    hints: blockingRule
      ? [`robots.txt blocks all crawlers with Disallow: ${blockingRule}`]
      : [],
    validation: {
      errors: parsed.errors,
      warnings: parsed.warnings,
      groups: parsed.groups.length,
      sitemaps: parsed.sitemaps,
    },
    hasRemoteDebug: false,
  }
})
