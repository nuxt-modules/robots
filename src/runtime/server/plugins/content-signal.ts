import { getResponseHeader, getResponseStatus, setHeader } from '#nuxtseo/h3'
import { defineNitroPlugin } from '#nuxtseo/nitro'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'

function setRobotsHeaderIfUnsent(event: any, value: string) {
  if (!event?.node?.res?.headersSent)
    setHeader(event, 'X-Robots-Tag', value)
}

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('beforeResponse', (event) => {
    const { contentSignalHeader, header, robotsDisabledValue } = useRuntimeConfigNuxtRobots(event)
    if (contentSignalHeader && getResponseHeader(event, 'content-signal') === undefined)
      setHeader(event, 'Content-Signal', contentSignalHeader)
    if (!header)
      return
    if (getResponseStatus(event) >= 400) {
      setRobotsHeaderIfUnsent(event, robotsDisabledValue)
    }
    else if (event.context._robotsHeaderUpdated && event.context.robots?.rule) {
      setRobotsHeaderIfUnsent(event, event.context.robots.rule)
    }
  })
  nitro.hooks.hook('error', (error, { event }) => {
    if (!event)
      return
    const { header, robotsDisabledValue } = useRuntimeConfigNuxtRobots(event)
    if (!header)
      return
    const status = (error as { statusCode?: number, status?: number })?.statusCode
      ?? (error as { statusCode?: number, status?: number })?.status
      ?? getResponseStatus(event)
    if (status >= 400)
      setRobotsHeaderIfUnsent(event, robotsDisabledValue)
  })
})
