<script setup lang="ts">
import { useBotDetection, useRobotsRule } from '#robots/app'
import { useBotDetection as useDeepBotDetection } from '#robots/app/composables/useBotDetection'
import { useRoute } from 'nuxt/app'
// `/swr` keeps the rule from robots.txt, which depends on the user agent
const rule = useRoute().path === '/swr' ? undefined : useRobotsRule({ noindex: true, nofollow: true })
const { isBot } = useBotDetection()
const { isBot: deepBot } = useDeepBotDetection()
</script>

<template>
  <div>{{ rule }}:{{ isBot }}:deep:{{ deepBot }}</div>
</template>
