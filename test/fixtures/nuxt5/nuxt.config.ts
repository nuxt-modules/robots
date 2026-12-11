import NuxtRobots from '@nuxtjs/robots'
import NuxtSiteConfig from 'nuxt-site-config'

export default defineNuxtConfig({
  workspaceDir: import.meta.dirname,
  vite: { resolve: { dedupe: ['nuxt', 'vue', 'vue-router'] } },
  modules: [NuxtSiteConfig, NuxtRobots],
  site: {
    url: 'https://nuxt5.example.com',
  },
  robots: {
    credits: false,
    debug: true,
    contentSignalHeader: true,
    groups: [{ userAgent: '*', contentSignal: 'ai-train=no, search=yes' }],
  },
  routeRules: {
    '/swr': {
      swr: 60,
    },
    '/api/route-rules': {
      robots: { index: false, 'max-snippet': 120 },
    },
    '/private': {
      robots: false,
    },
    '/explicit-header': {
      headers: { 'x-robots-tag': 'noindex, noarchive', 'CONTENT-SIGNAL': 'search=no' },
    },
  },
  nitro: {
    // before the module plugin that resolves the robots.txt rules for pages
    plugins: ['~~/server/robots-groups.ts'],
  },
  compatibilityDate: '2026-10-06',
})
