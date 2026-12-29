import { getResponseHeader, setHeader } from '#nuxtseo/h3'
import { defineNitroPlugin } from '#nuxtseo/nitro'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('beforeResponse', (event) => {
    const { contentSignalHeader, header } = useRuntimeConfigNuxtRobots(event)
    if (contentSignalHeader && getResponseHeader(event, 'content-signal') === undefined)
      setHeader(event, 'Content-Signal', contentSignalHeader)
    if (!header || !event.context._robotsHeaderUpdated || event?.node?.res?.headersSent)
      return
    const headerValues = event.context._robotsHeaderValues as string[] | undefined
    if (headerValues?.length) {
      event.node.res.setHeader('X-Robots-Tag', headerValues.length === 1
        ? headerValues[0]!
        : headerValues)
    }
    else if (event.context.robots?.rule) {
      setHeader(event, 'X-Robots-Tag', event.context.robots.rule)
    }
  })
})
