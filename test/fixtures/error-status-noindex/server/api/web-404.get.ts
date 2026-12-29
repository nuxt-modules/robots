import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler(() => {
  return new Response('missing', { status: 404 })
})
