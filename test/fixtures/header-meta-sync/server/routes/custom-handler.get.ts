import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler((event) => {
  event.res.headers.set('X-Robots-Tag', 'noindex')
  return 'custom handler'
})
