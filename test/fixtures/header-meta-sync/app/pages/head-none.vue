<script setup lang="ts">
import { useHead } from 'nuxt/app'

useHead({
  meta: [
    { name: 'robots', content: 'none' },
  ],
})
</script>

<template>
  <div>None via useHead</div>
</template>
