import { defineEventHandler } from 'nuxt/server'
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
    const { header } = nuxtRobotsConfig
    // a preview or a wildcard `Disallow: /`, which useRobotsRule() can't see in Site Config
    const siteIndexableOverride = getSiteIndexableOverride(e)
    // a preview skips the Site Config check, but never a wildcard `Disallow: /`
    const robotConfig = getPathRobotConfig(e, { skipSiteIndexable: siteIndexableOverride === true })
    if (header) {
      e.res.headers.set('X-Robots-Tag', robotConfig.rule)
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
