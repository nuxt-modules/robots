<script setup lang="ts">
import { useRobotsRule } from '#robots/app'
import { setResponseStatus } from 'nuxt/app'

setResponseStatus(404)
useRobotsRule(true)
</script>

<template>
  <div>Apiary 404</div>
</template>
