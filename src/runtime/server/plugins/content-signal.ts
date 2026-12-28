import { mergeDisabledRobotsRule } from '@nuxtjs/robots/util'
import { getResponseHeader, getResponseStatus, setHeader } from '#nuxtseo/h3'
import { defineNitroPlugin } from '#nuxtseo/nitro'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'

function isWebResponse(value: unknown): value is Response {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as Response).status === 'number'
    && (value as Response).headers
    && typeof (value as Response).headers.get === 'function',
  )
}

function collectExistingRobotsRules(event: any, webResponse?: Response): string[] {
  const existing: string[] = []
  const webHeader = webResponse?.headers.get('x-robots-tag')
  if (webHeader)
    existing.push(webHeader)
  const eventHeader = getResponseHeader(event, 'x-robots-tag')
  if (Array.isArray(eventHeader))
    existing.push(...eventHeader.map(String).filter(Boolean))
  else if (typeof eventHeader === 'string' && eventHeader)
    existing.push(eventHeader)
  if (event?.context?.robots?.rule)
    existing.push(event.context.robots.rule)
  return existing
}

function applyDisabledHeader(event: any, robotsDisabledValue: string, response?: { body?: unknown }) {
  const webResponse = isWebResponse(response?.body)
    ? response.body
    : undefined
  const value = mergeDisabledRobotsRule(robotsDisabledValue, collectExistingRobotsRules(event, webResponse))
  if (webResponse) {
    try {
      webResponse.headers.set('X-Robots-Tag', value)
    }
    catch {
      const headers = new Headers(webResponse.headers)
      headers.set('X-Robots-Tag', value)
      if (response) {
        response.body = new Response(webResponse.body, {
          status: webResponse.status,
          statusText: webResponse.statusText,
          headers,
        })
      }
    }
  }
  if (!event?.node?.res?.headersSent)
    setHeader(event, 'X-Robots-Tag', value)
}

function installErrorStatusFlushGuard(event: any, robotsDisabledValue: string) {
  const res = event?.node?.res
  if (!res || res.headersSent || event.context._robotsErrorGuardInstalled)
    return
  event.context._robotsErrorGuardInstalled = true

  const applyIfError = (statusCode?: number) => {
    const finalStatus = typeof statusCode === 'number'
      ? statusCode
      : res.statusCode
    if (finalStatus >= 400 && !res.headersSent)
      applyDisabledHeader(event, robotsDisabledValue)
  }

  if (typeof res.writeHead === 'function') {
    const originalWriteHead = res.writeHead.bind(res)
    res.writeHead = function (statusCode: number, ...args: any[]) {
      applyIfError(statusCode)
      return originalWriteHead(statusCode, ...args)
    }
  }
  if (typeof res.end === 'function') {
    const originalEnd = res.end.bind(res)
    res.end = function (...args: any[]) {
      applyIfError()
      return originalEnd(...args)
    }
  }
  if (typeof res.flushHeaders === 'function') {
    const originalFlushHeaders = res.flushHeaders.bind(res)
    res.flushHeaders = function () {
      applyIfError()
      return originalFlushHeaders()
    }
  }
}

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('beforeResponse', (event, response) => {
    const { contentSignalHeader, header, robotsDisabledValue } = useRuntimeConfigNuxtRobots(event)
    if (contentSignalHeader && getResponseHeader(event, 'content-signal') === undefined)
      setHeader(event, 'Content-Signal', contentSignalHeader)
    if (!header)
      return
    const webResponse = isWebResponse(response?.body)
      ? response.body
      : undefined
    const status = webResponse?.status || getResponseStatus(event)
    if (status >= 400)
      applyDisabledHeader(event, robotsDisabledValue, response)
  })
  nitro.hooks.hook('error', (_error, { event }) => {
    if (!event)
      return
    const { header, robotsDisabledValue } = useRuntimeConfigNuxtRobots(event)
    if (!header)
      return
    installErrorStatusFlushGuard(event, robotsDisabledValue)
  })
})
