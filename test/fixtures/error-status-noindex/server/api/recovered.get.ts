import { defineEventHandler } from 'nuxt/server'

export default defineEventHandler((event) => {
  ;(event as { captureError?: (err: Error) => void }).captureError?.(new Error('Recovered error'))
  return { ok: true }
})
