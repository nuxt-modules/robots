import type { NuxtRobotsRuntimeConfig } from '../../types'
import { defineNuxtPlugin, useHead, useRequestEvent, useRuntimeConfig } from 'nuxt/app'

export default defineNuxtPlugin({
  setup(nuxtApp) {
    const event = useRequestEvent()
    const ctx = event?.context?.robots
    const productionCtx = event?.context?.robotsProduction
    const prerenderedNotFound = import.meta.prerender && event?.path === '/404.html'
    const isErrorPage = prerenderedNotFound || Boolean(nuxtApp.ssrContext?.error) || Boolean(nuxtApp.payload?.error)
    // set from nitro, not available for internal routes except rendered error pages
    if (!event || (!ctx && !isErrorPage))
      return
    const { robotsDisabledValue } = useRuntimeConfig()['nuxt-robots'] as NuxtRobotsRuntimeConfig
    const hasError = () => {
      if (isErrorPage)
        return true
      const resEvent = event as { res?: { status?: number }, node?: { res?: { statusCode?: number } } }
      const status = resEvent.res?.status ?? resEvent.node?.res?.statusCode ?? 200
      return status >= 400
    }
    if (isErrorPage && ctx) {
      ctx.rule = robotsDisabledValue
      ctx.indexable = false
    }
    nuxtApp.ssrContext?.head.hooks?.hook('tags:afterResolve', ({ tags }) => {
      const forceDisabled = hasError()
      const resolvedMeta: string[] = []
      for (const tag of tags) {
        if (tag.tag !== 'meta' || tag.props.name?.toLowerCase() !== 'robots')
          continue
        // Error-page and 4xx/5xx metadata must not override the disabled rule.
        if (forceDisabled)
          tag.props.content = robotsDisabledValue
        if (typeof tag.props.content === 'string' && tag.props.content.trim())
          resolvedMeta.push(tag.props.content)
        if (import.meta.prerender)
          event.context.robotsMetaRendered = true
      }
      event.context._robotsResolvedMeta = resolvedMeta
    })
    useHead({
      meta: [
        {
          'name': 'robots',
          'content': () => hasError()
            ? robotsDisabledValue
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
