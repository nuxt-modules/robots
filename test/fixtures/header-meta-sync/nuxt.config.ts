import Robots from '../../../src/module'

export default defineNuxtConfig({
  modules: [Robots],
  site: { url: 'https://example.com', indexable: true },
  robots: { robotsTxt: false },
  routeRules: {
    '/locked': { robots: false },
    '/preserve-directives': { robots: 'index, nofollow, noimageindex' },
    '/override-header-noindex': { robots: 'index, nofollow' },
    '/override-noindex-header': { robots: 'index, nofollow' },
    '/scoped-header-noindex': { robots: 'googlebot: noarchive' },
  },
})
