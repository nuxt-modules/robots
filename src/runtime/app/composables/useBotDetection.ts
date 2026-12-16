import type { BotDetectionContext, UseBotDetectionOptions, UseBotDetectionReturn } from '../../types'
import { getBotDetection as getBotDetectionFromHeaders } from '@nuxtjs/robots/util'
import { useRequestEvent, useRequestHeaders, useState } from 'nuxt/app'
import { computed } from 'vue'
import { runFingerprinting } from '../utils/fingerprinting'

export function useBotDetection(options: UseBotDetectionOptions = {}): UseBotDetectionReturn {
  const botContext = useState<BotDetectionContext | null>('robots:bot-context', () => {
    // Initialize server-side detection on first call
    if (import.meta.server) {
      const event = useRequestEvent()
      if (event) {
        const headers = useRequestHeaders()
        return getBotDetectionFromHeaders(headers)
      }
    }

    // SPA fallback: use navigator.userAgent
    if (import.meta.client) {
      return getBotDetectionFromHeaders({ 'user-agent': navigator.userAgent })
    }

    return null
  })

  // Automatically run fingerprinting if enabled and on client
  if (options.fingerprint && import.meta.client) {
    // Skip if server already detected a bot
    if (!botContext.value?.isBot) {
      runFingerprinting().then(([result, error]) => {
        if (error) {
          options?.onFingerprintError?.(error)
        }
        else {
          // Update context with fingerprinting result
          if (result) {
            botContext.value = result
          }
          else {
            // No bot detected, update context to reflect fingerprinting ran
            botContext.value = {
              isBot: false,
              trusted: false,
            }
          }
          // Call the result callback with the final context
          options?.onFingerprintResult?.(botContext.value)
        }
      })
    }
  }

  return {
    // Whether we've detected a bot
    isBot: computed(() => botContext.value?.isBot ?? false),

    // Bot name
    botName: computed(() => botContext.value?.botName),

    // Bot category
    botCategory: computed(() => botContext.value?.botCategory),

    // Cloudflare's verified bot category, when Cloudflare verifies the bot
    verifiedBotCategory: computed(() => botContext.value?.verifiedBotCategory),

    // Whether the bot is trusted
    trusted: computed(() => botContext.value?.trusted),

    // Clear detection state
    reset: () => {
      botContext.value = null
    },
  }
}
