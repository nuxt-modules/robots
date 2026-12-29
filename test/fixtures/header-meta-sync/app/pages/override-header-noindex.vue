<script setup lang="ts">
import { useResponseHeader, useSeoMeta } from 'nuxt/app'

useResponseHeader('X-Robots-Tag').value = 'index, noarchive'
useSeoMeta({
  robots: 'noindex',
})
</script>

<template>
  <div>Override header with noindex meta</div>
</template>
