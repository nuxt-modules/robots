import type { NuxtRobotsRuntimeConfig } from '../../types'
import { defineNuxtPlugin, useHead, useRequestEvent, useRuntimeConfig } from 'nuxt/app'

export default defineNuxtPlugin({
  setup(nuxtApp) {
    const event = useRequestEvent()
    if (!event)
      return
    const ctx = event.context?.robots
    const productionCtx = event.context?.robotsProduction
    const prerenderedNotFound = import.meta.prerender && event.path === '/404.html'
    const { robotsDisabledValue } = useRuntimeConfig()['nuxt-robots'] as NuxtRobotsRuntimeConfig
    if (prerenderedNotFound && ctx) {
      ctx.rule = robotsDisabledValue
      ctx.indexable = false
    }
    nuxtApp.ssrContext?.head.hooks?.hook('tags:afterResolve', ({ tags }) => {
      const robotsMetaContents: string[] = []
      for (const tag of tags) {
        if (tag.tag !== 'meta' || tag.props.name?.toLowerCase() !== 'robots')
          continue
        // Error-page metadata must not make the static 404 fallback indexable.
        if (prerenderedNotFound)
          tag.props.content = robotsDisabledValue
        const content = typeof tag.props.content === 'string'
          ? tag.props.content.trim()
          : ''
        if (content)
          robotsMetaContents.push(content)
        if (import.meta.prerender)
          event.context.robotsMetaRendered = true
      }
      event.context._robotsMetaContents = robotsMetaContents
    })
    // set from nitro, not available for internal routes
    if (!ctx)
      return
    useHead({
      meta: [
        {
          'name': 'robots',
          'content': () => ctx.rule || '',
          'data-hint': () => import.meta.dev && ctx.debug?.source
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
