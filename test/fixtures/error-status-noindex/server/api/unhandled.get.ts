import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler(() => {
  throw new Error('Unhandled API Boom')
})
