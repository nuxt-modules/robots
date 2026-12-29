import type { NuxtRobotsRuntimeConfig } from '../../types'
import { isNoIndexRule, isPermanentErrorStatus, mergeDisabledRobotsRule } from '@nuxtjs/robots/util'
import { defineNuxtPlugin, useHead, useRequestEvent, useRuntimeConfig } from 'nuxt/app'

function getExistingEventHeader(event: any): string[] {
  const header = event?.res?.headers?.get?.('x-robots-tag')
    ?? event?.node?.res?.getHeader?.('x-robots-tag')
  if (Array.isArray(header))
    return header.map(String).filter(Boolean)
  if (typeof header === 'string' && header)
    return [header]
  return []
}

export default defineNuxtPlugin({
  setup(nuxtApp) {
    const event = useRequestEvent()
    if (!event)
      return
    const ctx = event.context?.robots
    const productionCtx = event.context?.robotsProduction
    const prerenderedNotFound = import.meta.prerender && event.path === '/404.html'
    const { robotsDisabledValue } = useRuntimeConfig()['nuxt-robots'] as NuxtRobotsRuntimeConfig

    const getErrorStatus = (): number => {
      if (prerenderedNotFound)
        return 404
      const ssrError = nuxtApp.ssrContext?.error as { statusCode?: number, status?: number } | undefined
      const payloadError = nuxtApp.payload?.error as { statusCode?: number, status?: number } | undefined
      const errStatus = ssrError?.statusCode
        ?? ssrError?.status
        ?? payloadError?.statusCode
        ?? payloadError?.status
      if (typeof errStatus === 'number')
        return errStatus
      const resEvent = event as { res?: { status?: number }, node?: { res?: { statusCode?: number } } }
      const resStatus = resEvent.res?.status ?? resEvent.node?.res?.statusCode ?? 200
      if (resStatus >= 400)
        return resStatus
      return (ssrError || payloadError)
        ? 500
        : resStatus
    }

    const resolveDisabledRule = (existing?: string) => mergeDisabledRobotsRule(
      robotsDisabledValue,
      [
        existing,
        event.context?.robots?.rule,
      ].filter((value): value is string => Boolean(value)),
    )

    const isAlreadyNonIndexable = (metaContents: string[] = []): boolean => {
      if (event.context?.robots?.indexable === false)
        return true
      const rules = [
        ...metaContents,
        ...getExistingEventHeader(event),
      ]
      if (event.context?.robots?.rule)
        rules.push(event.context.robots.rule)
      return isNoIndexRule(rules)
    }

    const initialStatus = getErrorStatus()
    if (isPermanentErrorStatus(initialStatus) && ctx) {
      ctx.rule = resolveDisabledRule(ctx.rule)
      ctx.indexable = false
    }

    nuxtApp.ssrContext?.head.hooks?.hook('tags:afterResolve', ({ tags }) => {
      const status = getErrorStatus()
      const permanentNoIndex = isPermanentErrorStatus(status)
      const transientError = !permanentNoIndex && status >= 400

      if (transientError) {
        const metaContents = tags
          .filter(tag => tag.tag === 'meta' && tag.props.name?.toLowerCase() === 'robots' && typeof tag.props.content === 'string')
          .map(tag => String(tag.props.content))
        if (!isAlreadyNonIndexable(metaContents)) {
          for (let i = tags.length - 1; i >= 0; i--) {
            const tag = tags[i]!
            if (tag.tag === 'meta' && tag.props.name?.toLowerCase() === 'robots')
              tags.splice(i, 1)
          }
          return
        }
        if (!metaContents.length) {
          tags.push({
            tag: 'meta',
            props: {
              name: 'robots',
              content: event.context?.robots?.rule || robotsDisabledValue,
            },
          })
        }
        return
      }

      let hasRobotsMeta = false
      for (const tag of tags) {
        if (tag.tag !== 'meta' || tag.props.name?.toLowerCase() !== 'robots')
          continue
        hasRobotsMeta = true
        // Permanent error-page metadata (404/410/451) must not override the disabled rule.
        if (permanentNoIndex) {
          tag.props.content = resolveDisabledRule(typeof tag.props.content === 'string'
            ? tag.props.content
            : undefined)
        }
        if (import.meta.prerender)
          event.context.robotsMetaRendered = true
      }
      if (permanentNoIndex && !hasRobotsMeta) {
        tags.push({
          tag: 'meta',
          props: {
            name: 'robots',
            content: resolveDisabledRule(),
          },
        })
        if (import.meta.prerender)
          event.context.robotsMetaRendered = true
      }
    })

    if (!ctx && !isPermanentErrorStatus(initialStatus))
      return

    useHead({
      meta: [
        {
          'name': 'robots',
          'content': () => {
            const status = getErrorStatus()
            if (isPermanentErrorStatus(status))
              return resolveDisabledRule(ctx?.rule)
            if (status >= 400 && !isAlreadyNonIndexable())
              return undefined
            return ctx?.rule || ''
          },
          'data-hint': () => import.meta.dev && ctx?.debug?.source
            ? [ctx.debug?.source, ctx.debug?.line].filter(Boolean).join(',')
            : undefined,
          'data-production-content': () => import.meta.dev && productionCtx?.rule
            ? productionCtx.rule
            : undefined,
        },
      ],
    })
  },
})
