<script setup lang="ts">
import { setResponseStatus, useSeoMeta } from 'nuxt/app'

setResponseStatus(404)
useSeoMeta({
  robots: 'index, follow',
})
</script>

<template>
  <div>Status 404 override</div>
</template>
