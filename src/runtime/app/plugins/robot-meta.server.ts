import type { NuxtRobotsRuntimeConfig } from '../../types'
import { mergeDisabledRobotsRule } from '@nuxtjs/robots/util'
import { defineNuxtPlugin, useHead, useRequestEvent, useRuntimeConfig } from 'nuxt/app'

export default defineNuxtPlugin({
  setup(nuxtApp) {
    const event = useRequestEvent()
    if (!event)
      return
    const ctx = event.context?.robots
    const productionCtx = event.context?.robotsProduction
    const prerenderedNotFound = import.meta.prerender && event.path === '/404.html'
    const isErrorPage = prerenderedNotFound || Boolean(nuxtApp.ssrContext?.error) || Boolean(nuxtApp.payload?.error)
    const { robotsDisabledValue } = useRuntimeConfig()['nuxt-robots'] as NuxtRobotsRuntimeConfig
    const hasError = () => {
      if (isErrorPage)
        return true
      const resEvent = event as { res?: { status?: number }, node?: { res?: { statusCode?: number } } }
      const status = resEvent.res?.status ?? resEvent.node?.res?.statusCode ?? 200
      return status >= 400
    }
    const resolveDisabledRule = (existing?: string) => mergeDisabledRobotsRule(
      robotsDisabledValue,
      [existing, event.context?.robots?.rule].filter((value): value is string => Boolean(value)),
    )
    if (isErrorPage && ctx) {
      ctx.rule = resolveDisabledRule(ctx.rule)
      ctx.indexable = false
    }
    nuxtApp.ssrContext?.head.hooks?.hook('tags:afterResolve', ({ tags }) => {
      const forceDisabled = hasError()
      let hasRobotsMeta = false
      for (const tag of tags) {
        if (tag.tag !== 'meta' || tag.props.name?.toLowerCase() !== 'robots')
          continue
        hasRobotsMeta = true
        // Error-page and 4xx/5xx metadata must not override the disabled rule.
        if (forceDisabled) {
          tag.props.content = resolveDisabledRule(typeof tag.props.content === 'string'
            ? tag.props.content
            : undefined)
        }
        if (import.meta.prerender)
          event.context.robotsMetaRendered = true
      }
      if (forceDisabled && !hasRobotsMeta) {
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
    if (!ctx && !isErrorPage)
      return
    useHead({
      meta: [
        {
          'name': 'robots',
          'content': () => hasError()
            ? resolveDisabledRule(ctx?.rule)
            : (ctx?.rule || ''),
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
