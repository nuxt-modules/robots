<script setup lang="ts">
import { useSeoMeta } from 'nuxt/app'

useSeoMeta({
  robots: 'noindex',
})
</script>

<template>
  <div>Scoped header with noindex meta</div>
</template>
