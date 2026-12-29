<script setup lang="ts">
import { useBotDetection, useRobotsRule } from '#robots/app'
import { useBotDetection as useDeepBotDetection } from '#robots/app/composables/useBotDetection'
import { setResponseStatus, useRequestURL } from 'nuxt/app'

const mode = useRequestURL().searchParams.get('meta')
let rule: ReturnType<typeof useRobotsRule> | undefined
if (mode === 'status404') {
  setResponseStatus(404)
}
else {
  rule = useRobotsRule({ noindex: true, nofollow: true })
}
const { isBot } = useBotDetection()
const { isBot: deepBot } = useDeepBotDetection()
</script>

<template>
  <div>{{ rule }}:{{ isBot }}:deep:{{ deepBot }}</div>
</template>
