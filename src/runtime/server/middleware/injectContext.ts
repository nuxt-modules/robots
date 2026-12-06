import { defineEventHandler } from 'nuxt/server'
import { getPathRobotConfig } from '../composables/getPathRobotConfig'
import { getSiteRobotConfig, isMockProductionEnv } from '../composables/getSiteRobotConfig'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'

export default defineEventHandler(async (e) => {
  if (e.url.pathname === '/robots.txt' || e.url.pathname.startsWith('/__') || e.url.pathname.startsWith('/api') || e.url.pathname.startsWith('/_nuxt')) {
    // Search engines can index JSON. A non-indexable site sends noindex on these paths too.
    const { header, robotsDisabledValue } = useRuntimeConfigNuxtRobots(e)
    const siteIndexable = getSiteRobotConfig(e).indexable
    // a page under one of these prefixes (e.g. /apiary) can still call useRobotsRule()
    e.context.robotsSiteIndexable = siteIndexable
    if (header && !siteIndexable)
      e.res.headers.set('X-Robots-Tag', robotsDisabledValue)
    return
  }
  const nuxtRobotsConfig = useRuntimeConfigNuxtRobots(e)
  if (nuxtRobotsConfig) {
    const { header } = nuxtRobotsConfig
    const skipSiteIndexable = isMockProductionEnv(e)
    const robotConfig = getPathRobotConfig(e, { skipSiteIndexable })
    if (header) {
      e.res.headers.set('X-Robots-Tag', robotConfig.rule)
    }
    e.context.robots = robotConfig
    // the site-level decision, so useRobotsRule() can't override it
    e.context.robotsSiteIndexable = getSiteRobotConfig(e).indexable

    // also compute production config for devtools
    if (import.meta.dev) {
      const productionRobotConfig = getPathRobotConfig(e, { skipSiteIndexable: true })
      e.res.headers.set('X-Robots-Production', productionRobotConfig.rule)
      e.context.robotsProduction = productionRobotConfig
    }
  }
})
