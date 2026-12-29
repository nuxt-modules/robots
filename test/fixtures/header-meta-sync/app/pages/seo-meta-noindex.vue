<script setup lang="ts">
import { useSeoMeta } from 'nuxt/app'

useSeoMeta({
  robots: 'noindex',
})
</script>

<template>
  <div>Noindex via useSeoMeta</div>
</template>
