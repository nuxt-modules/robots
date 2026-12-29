import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler(() => {
  return new Response('service unavailable', {
    status: 503,
    headers: { 'X-Robots-Tag': 'index, follow' },
  })
})
