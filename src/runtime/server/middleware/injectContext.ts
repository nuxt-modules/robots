import { robotsTxtVariesByUserAgent } from '@nuxtjs/robots/util'
import { defineEventHandler, getRouteRules } from 'nuxt/server'
import { useNitroApp } from '#nuxtseo/nitro'
import { getPathRobotConfig } from '../composables/getPathRobotConfig'
import { getSiteIndexableOverride, getSiteRobotConfig } from '../composables/getSiteRobotConfig'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'

export default defineEventHandler(async (e) => {
  if (e.url.pathname === '/robots.txt' || e.url.pathname.startsWith('/__') || e.url.pathname.startsWith('/api') || e.url.pathname.startsWith('/_nuxt')) {
    // Search engines can index JSON. A non-indexable site sends noindex on these paths too.
    const { header, robotsDisabledValue } = useRuntimeConfigNuxtRobots(e)
    // a page under one of these prefixes (e.g. /apiary) can still call useRobotsRule()
    e.context.robotsSiteIndexableOverride = getSiteIndexableOverride(e)
    if (header && !getSiteRobotConfig(e).indexable)
      e.res.headers.set('X-Robots-Tag', robotsDisabledValue)
    return
  }
  const nuxtRobotsConfig = useRuntimeConfigNuxtRobots(e)
  if (nuxtRobotsConfig) {
    const { header, pageRulesByUserAgent } = nuxtRobotsConfig
    // a preview or a wildcard `Disallow: /`, which useRobotsRule() can't see in Site Config
    const siteIndexableOverride = getSiteIndexableOverride(e)
    // a preview skips the Site Config check, but never a wildcard `Disallow: /`
    const skipSiteIndexable = siteIndexableOverride === true
    const robotConfig = getPathRobotConfig(e, { skipSiteIndexable })
    if (header) {
      e.res.headers.set('X-Robots-Tag', robotConfig.rule)
    }
    // the rule depends on the user agent, so a cache must not serve one crawler's response to another
    if (pageRulesByUserAgent && (skipSiteIndexable || getSiteRobotConfig(e).indexable) && robotsTxtVariesByUserAgent(useNitroApp()._robots.ctx.groups, `${e.url.pathname}${e.url.search}`, { skipRootDisallow: skipSiteIndexable })) {
      // the response hooks add `Vary: User-Agent` after the Nitro route cache, which skips a response that varies by an unkeyed header
      e.context.robotsVaryUserAgent = true
      // Nitro caches the page by path and shares the HTML between crawlers. The meta tag then
      // keeps the rule of the crawlers robots.txt allows, and the header keeps the per-crawler rule.
      const routeRules = getRouteRules(e) as { cache?: unknown, isr?: unknown }
      if (routeRules.cache || routeRules.isr)
        e.context.robotsSharedRule = getPathRobotConfig(e, { skipSiteIndexable, skipRobotsTxt: true }).rule
    }
    e.context.robots = robotConfig
    e.context.robotsSiteIndexableOverride = siteIndexableOverride

    // also compute production config for devtools
    if (import.meta.dev) {
      const productionRobotConfig = getPathRobotConfig(e, { skipSiteIndexable: true })
      e.res.headers.set('X-Robots-Production', productionRobotConfig.rule)
      e.context.robotsProduction = productionRobotConfig
    }
  }
})
