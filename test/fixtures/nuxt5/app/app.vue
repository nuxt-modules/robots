<script setup lang="ts">
import { useBotDetection, useRobotsRule } from '#robots/app'
import { useBotDetection as useDeepBotDetection } from '#robots/app/composables/useBotDetection'
import { setResponseStatus, useRequestURL, useResponseHeader, useSeoMeta } from 'nuxt/app'

const mode = useRequestURL().searchParams.get('meta')
let rule: ReturnType<typeof useRobotsRule> | undefined
if (mode === 'noindex') {
  useSeoMeta({ robots: 'noindex' })
}
else if (mode === 'header-and-meta-noindex') {
  useResponseHeader('X-Robots-Tag').value = 'noindex'
  useSeoMeta({ robots: 'noindex' })
}
else if (mode === 'attempt-index') {
  useResponseHeader('X-Robots-Tag').value = 'index, follow'
  useSeoMeta({ robots: 'index, follow' })
}
else if (mode === 'status404') {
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
