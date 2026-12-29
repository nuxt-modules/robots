<script setup lang="ts">
import { useHead } from 'nuxt/app'

useHead({
  meta: [
    { name: 'robots', content: 'noindex,\u202Fnofollow' },
  ],
})
</script>

<template>
  <div>Unicode whitespace in robots meta</div>
</template>
