import { defineNuxtPlugin, useRequestURL } from 'nuxt/app'
import { updateSiteConfig } from '#site-config/app/composables/updateSiteConfig'

// Sets the site's indexable flag per request, after the robots server middleware has run.
export default defineNuxtPlugin(() => {
  const indexable = useRequestURL().searchParams.get('siteIndexable')
  if (indexable)
    updateSiteConfig({ indexable: indexable === 'true' })
})
