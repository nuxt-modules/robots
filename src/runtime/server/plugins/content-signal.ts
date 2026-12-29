import { isPermanentErrorStatus, isUnscopedNoIndexRule, mergeDisabledRobotsRule } from '@nuxtjs/robots/util'
import { getResponseHeader, getResponseStatus, setHeader } from '#nuxtseo/h3'
import { defineNitroPlugin } from '#nuxtseo/nitro'
import { useRuntimeConfigNuxtRobots } from '../composables/useRuntimeConfigNuxtRobots'

type ErrorRobotsAction
  = | { _tag: 'noop' }
    | { _tag: 'set', value: string }
    | { _tag: 'strip' }

function isWebResponse(value: unknown): value is Response {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as Response).status === 'number'
    && (value as Response).headers
    && typeof (value as Response).headers.get === 'function',
  )
}

function extractHeaderArgRobotsValues(headersArg: unknown): string[] {
  if (!headersArg || typeof headersArg !== 'object')
    return []
  if (Array.isArray(headersArg)) {
    const values: string[] = []
    for (let i = 0; i + 1 < headersArg.length; i += 2) {
      if (String(headersArg[i]).toLowerCase() === 'x-robots-tag' && headersArg[i + 1])
        values.push(String(headersArg[i + 1]))
    }
    return values
  }
  const values: string[] = []
  for (const [key, val] of Object.entries(headersArg as Record<string, unknown>)) {
    if (key.toLowerCase() !== 'x-robots-tag' || val == null)
      continue
    if (Array.isArray(val))
      values.push(...val.map(String).filter(Boolean))
    else if (String(val))
      values.push(String(val))
  }
  return values
}

function mutateWriteHeadHeadersArg(headersArg: unknown, action: { _tag: 'set', value: string } | { _tag: 'strip' }): unknown {
  if (!headersArg || typeof headersArg !== 'object')
    return headersArg
  if (Array.isArray(headersArg)) {
    const next: unknown[] = []
    for (let i = 0; i < headersArg.length; i += 2) {
      if (String(headersArg[i]).toLowerCase() === 'x-robots-tag')
        continue
      next.push(headersArg[i])
      if (i + 1 < headersArg.length)
        next.push(headersArg[i + 1])
    }
    if (action._tag === 'set')
      next.push('X-Robots-Tag', action.value)
    return next
  }
  const next: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(headersArg as Record<string, unknown>)) {
    if (key.toLowerCase() === 'x-robots-tag')
      continue
    next[key] = val
  }
  if (action._tag === 'set')
    next['X-Robots-Tag'] = action.value
  return next
}

function collectExistingRobotsRules(event: any, webResponse?: Response, headersArg?: unknown): string[] {
  const existing: string[] = []
  existing.push(...extractHeaderArgRobotsValues(headersArg))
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

function resolveErrorRobotsAction(
  event: any,
  status: number,
  robotsDisabledValue: string,
  webResponse?: Response,
  headersArg?: unknown,
): ErrorRobotsAction {
  if (status < 400)
    return { _tag: 'noop' }
  const existing = collectExistingRobotsRules(event, webResponse, headersArg)
  if (isPermanentErrorStatus(status)) {
    return {
      _tag: 'set',
      value: mergeDisabledRobotsRule(robotsDisabledValue, existing),
    }
  }
  const alreadyNonIndexable = event?.context?.robots?.indexable === false || isUnscopedNoIndexRule(existing)
  return alreadyNonIndexable
    ? { _tag: 'noop' }
    : { _tag: 'strip' }
}

function applyWebResponseAction(webResponse: Response, action: { _tag: 'set', value: string } | { _tag: 'strip' }, response?: { body?: unknown }) {
  try {
    if (action._tag === 'set')
      webResponse.headers.set('X-Robots-Tag', action.value)
    else
      webResponse.headers.delete('X-Robots-Tag')
  }
  catch {
    const headers = new Headers(webResponse.headers)
    if (action._tag === 'set')
      headers.set('X-Robots-Tag', action.value)
    else
      headers.delete('X-Robots-Tag')
    if (response) {
      response.body = new Response(webResponse.body, {
        status: webResponse.status,
        statusText: webResponse.statusText,
        headers,
      })
    }
  }
}

function applyErrorStatusAction(event: any, status: number, robotsDisabledValue: string, response?: { body?: unknown }) {
  const webResponse = isWebResponse(response?.body)
    ? response.body
    : undefined
  const action = resolveErrorRobotsAction(event, status, robotsDisabledValue, webResponse)
  if (action._tag === 'noop')
    return
  if (webResponse)
    applyWebResponseAction(webResponse, action, response)
  const res = event?.node?.res
  if (res && !res.headersSent) {
    if (action._tag === 'set')
      setHeader(event, 'X-Robots-Tag', action.value)
    else if (typeof res.removeHeader === 'function')
      res.removeHeader('x-robots-tag')
  }
}

function installErrorStatusFlushGuard(event: any, robotsDisabledValue: string) {
  const res = event?.node?.res
  if (!res || res.headersSent || event.context._robotsErrorGuardInstalled)
    return
  event.context._robotsErrorGuardInstalled = true

  let applied = false
  const applyOnce = (statusCode?: number, headersArg?: unknown): ErrorRobotsAction => {
    if (applied || res.headersSent)
      return { _tag: 'noop' }
    applied = true
    const finalStatus = typeof statusCode === 'number'
      ? statusCode
      : res.statusCode
    const action = resolveErrorRobotsAction(event, finalStatus, robotsDisabledValue, undefined, headersArg)
    if (action._tag === 'set')
      setHeader(event, 'X-Robots-Tag', action.value)
    else if (action._tag === 'strip' && typeof res.removeHeader === 'function')
      res.removeHeader('x-robots-tag')
    return action
  }

  if (typeof res.writeHead === 'function') {
    const originalWriteHead = res.writeHead.bind(res)
    res.writeHead = function (statusCode: number, ...args: any[]) {
      const headersIndex = typeof args[0] === 'string'
        ? 1
        : 0
      const headersArg = args[headersIndex]
      const action = applyOnce(statusCode, headersArg)
      if (action._tag !== 'noop' && headersArg && typeof headersArg === 'object') {
        const nextArgs = [...args]
        nextArgs[headersIndex] = mutateWriteHeadHeadersArg(headersArg, action)
        return originalWriteHead(statusCode, ...nextArgs)
      }
      return originalWriteHead(statusCode, ...args)
    }
  }
  if (typeof res.end === 'function') {
    const originalEnd = res.end.bind(res)
    res.end = function (...args: any[]) {
      applyOnce()
      return originalEnd(...args)
    }
  }
  if (typeof res.flushHeaders === 'function') {
    const originalFlushHeaders = res.flushHeaders.bind(res)
    res.flushHeaders = function () {
      applyOnce()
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
      applyErrorStatusAction(event, status, robotsDisabledValue, response)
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
