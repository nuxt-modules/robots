import { normalizeGroup } from '@nuxtjs/robots/util'
import { definePlugin } from 'nitro'

// a crawler-specific group added at runtime, so the build-time Content-Signal header stays site-wide
export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('robots:config', (ctx) => {
    ctx.groups.push(normalizeGroup({ userAgent: ['GPTBot'], disallow: ['/'] }))
  })
})
