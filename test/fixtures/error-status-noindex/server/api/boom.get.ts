import { createError, defineEventHandler } from 'nuxt/server'

export default defineEventHandler(() => {
  throw createError({
    statusCode: 500,
    statusMessage: 'API Boom',
  })
})
