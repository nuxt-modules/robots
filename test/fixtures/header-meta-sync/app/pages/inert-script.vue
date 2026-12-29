<script setup lang="ts">
import { useHead } from 'nuxt/app'

useHead({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({ note: '<meta name="robots" content="noindex">' }),
    },
  ],
})
</script>

<template>
  <div>Script mentions robots meta</div>
</template>
