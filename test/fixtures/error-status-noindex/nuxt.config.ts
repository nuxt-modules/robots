import Robots from '../../../src/module'

export default defineNuxtConfig({
  modules: [Robots],
  site: { url: 'https://example.com', indexable: true },
  robots: { robotsTxt: false },
  routeRules: {
    '/noai-404': { robots: { noindex: true, noai: true } },
    '/locked-500': { robots: false },
  },
})
