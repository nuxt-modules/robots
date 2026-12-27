import { createError, defineEventHandler } from 'nuxt/server'

export default defineEventHandler(() => {
  throw createError({
    statusCode: 500,
    statusMessage: 'Nuxt 5 API Boom',
  })
})
