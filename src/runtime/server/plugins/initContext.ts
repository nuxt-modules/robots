import { createPatternMap, isUnscopedNoIndexRule, mergeRobotsHeaderWithConfiguredRestrictions, normalizeRobotsHeaderValue, reconcileRobotsHeaderWithMeta } from '@nuxtjs/robots/util'
import { getRouteRules } from 'nuxt/server'
// @ts-expect-error Virtual server template registered by the module.
import { ROBOTS_SSR_DEFAULT } from '#nuxt-robots/ssr-default.mjs'
import { defineNitroPlugin } from '#nuxtseo/nitro'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'
import { logger } from '../logger'
import { resolveRobotsTxtContext } from '../util'

const PRERENDER_NO_SSR_ROUTES = new Set(['/index.html', '/200.html', '/404.html'])
const warnedConflicts = new Set<string>()

function warnConflictOnce(key: string, message: string) {
  if (warnedConflicts.has(key))
    return
  if (warnedConflicts.size < 500)
    warnedConflicts.add(key)
  logger.warn(message)
}

function getEventRobotsHeaders(event: any): string[] {
  if (event?.node?.res && typeof event.node.res.getHeader === 'function') {
    const value = event.node.res.getHeader('x-robots-tag')
    if (Array.isArray(value)) {
      const fields = value.map(String).filter(Boolean)
      if (fields.length)
        return fields
    }
  }
  if (event?.res?.headers && typeof event.res.headers.get === 'function') {
    const value = event.res.headers.get('x-robots-tag')
    if (value)
      return [value]
  }
  if (event?.node?.res && typeof event.node.res.getHeader === 'function') {
    const value = event.node.res.getHeader('x-robots-tag')
    if (typeof value === 'string' && value)
      return [value]
  }
  return []
}

function setEventRobotsHeader(event: any, value: string) {
  const headerValue = normalizeRobotsHeaderValue(value)
  if (!headerValue)
    return
  if (event?.res?.headers && typeof event.res.headers.set === 'function')
    event.res.headers.set('X-Robots-Tag', headerValue)
  if (event?.node?.res && !event.node.res.headersSent)
    event.node.res.setHeader('X-Robots-Tag', headerValue)
}

// we need to init our state using a nitro plugin so the user doesn't throttle the resolve context hook
// important when we integrate with nuxt-simple-sitemap and we're checking thousands of URLs
export default defineNitroPlugin(async (nitroApp) => {
  const { robotsDisabledValue, botDetection } = useRuntimeConfigNuxtRobots()

  // Initialize bot detection pattern map if enabled
  if (botDetection !== false) {
    nitroApp._robotsPatternMap = createPatternMap()
  }

  nitroApp._robots = {} as typeof nitroApp._robots
  await resolveRobotsTxtContext(undefined, nitroApp)

  nitroApp.hooks.hook('render:html', (ctx, { event }) => {
    if (import.meta.prerender && !event.context.robotsMetaRendered) {
      // The app owns SSR metadata. Only inject a tag for an empty SPA shell.
      const routeOptions = getRouteRules(event)
      const isIsland = (process.env.NUXT_COMPONENT_ISLANDS && event.path.startsWith('/__nuxt_island'))
      const noSSR = !!(process.env.NUXT_NO_SSR)
        || event.context.nuxt?.noSSR
        || ((routeOptions.ssr ?? ROBOTS_SSR_DEFAULT) === false && !isIsland)
        || PRERENDER_NO_SSR_ROUTES.has(event.path)
      if (noSSR) {
        let rule = event.context.robots?.rule
        if (event.path === '/404.html')
          rule = robotsDisabledValue
        if (rule)
          ctx.head.push(`<meta name="robots" content="${rule}" />`)
      }
    }

    const { header } = useRuntimeConfigNuxtRobots(event)
    if (!header)
      return

    const contextRule = event.context.robots?.rule
    const observedHeaders = getEventRobotsHeaders(event)
    const hasObservedHeader = observedHeaders.length > 0
    const keepConfiguredNoIndex = Boolean(
      contextRule && isUnscopedNoIndexRule(contextRule) && hasObservedHeader && !isUnscopedNoIndexRule(observedHeaders),
    )

    let headerRule: string | readonly string[] | undefined
    if (keepConfiguredNoIndex) {
      headerRule = contextRule
      setEventRobotsHeader(event, contextRule!)
    }
    else if (hasObservedHeader) {
      const observedRule = observedHeaders.join(', ')
      const observedIsNoIndex = isUnscopedNoIndexRule(observedHeaders)
      if (observedIsNoIndex && contextRule && observedRule !== contextRule) {
        const merged = mergeRobotsHeaderWithConfiguredRestrictions(observedHeaders, contextRule)
        if (merged) {
          headerRule = merged
          event.context.robots = {
            ...event.context.robots,
            rule: merged,
            indexable: false,
          }
          event.context._robotsHeaderUpdated = true
          setEventRobotsHeader(event, merged)
        }
        else {
          headerRule = observedHeaders
          event.context.robots = {
            ...event.context.robots,
            rule: observedRule,
            indexable: false,
          }
        }
      }
      else {
        headerRule = (!observedIsNoIndex && contextRule && observedRule !== contextRule)
          ? [
              ...observedHeaders,
              contextRule,
            ]
          : observedHeaders
        if (observedRule !== contextRule) {
          event.context.robots = {
            ...event.context.robots,
            rule: observedRule,
            indexable: !observedIsNoIndex,
          }
        }
      }
    }
    else {
      headerRule = contextRule
    }
    if (!headerRule)
      return

    const reconciliation = reconcileRobotsHeaderWithMeta(headerRule, ctx.head.join(''))
    const path = event.path || (event as { url?: URL }).url?.pathname || '/'
    if (reconciliation._tag === 'TightenHeader') {
      event.context.robots = {
        ...event.context.robots,
        rule: reconciliation.nextHeaderRule,
        indexable: false,
      }
      event.context._robotsHeaderUpdated = true
      setEventRobotsHeader(event, reconciliation.nextHeaderRule)
      if (import.meta.dev) {
        warnConflictOnce(
          `tighten:${path}:${reconciliation.nextHeaderRule}`,
          `Page \`${path}\` rendered \`<meta name="robots" content="${reconciliation.metaRule}">\` while \`X-Robots-Tag\` was \`${reconciliation.headerRule}\`. Updated \`X-Robots-Tag\` to \`${reconciliation.nextHeaderRule}\`. Use \`useRobotsRule()\` or \`definePageMeta({ robots: false })\` instead.`,
        )
      }
    }
    else if (reconciliation._tag === 'KeepNoIndexHeader') {
      if (import.meta.dev) {
        warnConflictOnce(
          `keep:${path}:${reconciliation.headerRule}:${reconciliation.metaRule}`,
          `Page \`${path}\` rendered \`<meta name="robots" content="${reconciliation.metaRule}">\` while \`X-Robots-Tag\` is \`${reconciliation.headerRule}\`. Keeping \`X-Robots-Tag: ${reconciliation.headerRule}\` because the stricter directive wins. Use \`useRobotsRule()\` or \`definePageMeta({ robots })\` instead.`,
        )
      }
    }
  })
})
