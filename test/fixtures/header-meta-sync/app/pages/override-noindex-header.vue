<script setup lang="ts">
import { useResponseHeader, useSeoMeta } from 'nuxt/app'

useResponseHeader('X-Robots-Tag').value = 'noindex, noarchive'
useSeoMeta({
  robots: 'noindex',
})
</script>

<template>
  <div>Override noindex header with configured nofollow</div>
</template>
