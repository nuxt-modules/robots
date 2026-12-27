<script setup lang="ts">
import { createError } from 'nuxt/app'

throw createError({
  statusCode: 500,
  statusMessage: 'Boom',
})
</script>

<template>
  <div>Unreachable</div>
</template>
