<script setup lang="ts">
import { setResponseStatus, useSeoMeta } from 'nuxt/app'

setResponseStatus(404)
useSeoMeta({
  robots: 'index, follow',
})
</script>

<template>
  <div>Soft 404 attempting index</div>
</template>
