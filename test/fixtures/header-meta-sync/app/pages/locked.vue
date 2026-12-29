<script setup lang="ts">
import { useSeoMeta } from 'nuxt/app'

useSeoMeta({
  robots: 'index, follow',
})
</script>

<template>
  <div>Locked route attempting index</div>
</template>
