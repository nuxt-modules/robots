import { defineEventHandler, getQuery } from 'nuxt/server'
import { getPathRobotConfig, getSiteRobotConfig } from '#robots/server'

export default defineEventHandler((event) => {
  const path = String(getQuery(event).path || '/hidden')
  return {
    site: getSiteRobotConfig(event),
    page: getPathRobotConfig(event, { path }),
  }
})
