import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler(() => {
  return new Response('gone', { status: 410 })
})
