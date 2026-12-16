import type { UseBotDetectionOptions, UseBotDetectionReturn } from '../../types'
import type { ReactiveRobotsValue } from './useRobotsRule'
import { computed, ref } from 'vue'

export function useRobotsRule(_rule?: ReactiveRobotsValue) {
  return ref('')
}

export function useBotDetection(_options?: UseBotDetectionOptions): UseBotDetectionReturn {
  return {
    isBot: computed(() => false),
    botName: computed(() => undefined),
    botCategory: computed(() => undefined),
    verifiedBotCategory: computed(() => undefined),
    trusted: computed(() => undefined),
    reset: () => {},
  }
}
