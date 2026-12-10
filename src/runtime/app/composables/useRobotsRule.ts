import type { MaybeRef } from 'vue'
import type { RobotsValue } from '../../types'
import { robotsDirectivesFromObject } from '@nuxtjs/robots/util'
import {
  injectHead,
  useHead,
  useRequestEvent,
  useResponseHeader,
  useRuntimeConfig,
} from 'nuxt/app'
import { computed, getCurrentInstance, onBeforeUnmount, ref, toValue } from 'vue'
import { devRootDir } from '#build/nuxt.config.mjs'

/**
 * Reactive robot directive value type
 */
export type ReactiveRobotsValue = MaybeRef<RobotsValue>

/**
 * Get and set the current robots rule.
 * Supports standard directives (index, noindex, follow, nofollow) and
 * non-standard directives like noai and noimageai.
 */
export function useRobotsRule(rule?: ReactiveRobotsValue) {
  const head = injectHead()
  const vm = getCurrentInstance()
  if (import.meta.client && head) {
    // bit hacky but should work fine
    const robotsRef = ref<RobotsValue>(document.querySelector('meta[name="robots"]')?.getAttribute('content') || '')
    const _ = head.hooks?.hook('dom:rendered', () => {
      robotsRef.value = document.querySelector('meta[name="robots"]')?.getAttribute('content') || ''
    })
    // remove hook
    onBeforeUnmount(_)
    return robotsRef
  }
  const config = useRuntimeConfig()
  const event = useRequestEvent()
  const setRobotsHeader = useRobotsHeader()

  function setRobotsRule(rule: ReactiveRobotsValue | undefined) {
    const _rule = toValue(rule)
    if (!event || _rule == null)
      return

    let finalRule: string
    const robotsConfig = config['nuxt-robots'] as any
    const site = event.context.siteConfig?.get()
    const siteConfigIndexable = !site || (typeof site.indexable === 'undefined'
      ? site.env === 'production'
      : String(site.indexable) === 'true')
    // A preview or a wildcard `Disallow: /` wins. Otherwise read Site Config now, so an opt-out
    // set after the server middleware (e.g. per tenant) still applies.
    const siteIndexable = event.context.robotsSiteIndexableOverride ?? siteConfigIndexable

    // A non-indexable site keeps the disabled rule, whatever the page asks for
    if (!siteIndexable) {
      finalRule = robotsConfig.robotsDisabledValue
    }
    // Handle boolean values
    else if (typeof _rule === 'boolean') {
      finalRule = _rule ? robotsConfig.robotsEnabledValue : robotsConfig.robotsDisabledValue
    }
    // Handle object directive values
    else if (typeof _rule === 'object' && _rule !== null) {
      finalRule = robotsDirectivesFromObject(_rule).join(', ') || robotsConfig.robotsEnabledValue
    }
    // Handle string values
    else {
      finalRule = _rule as string
    }

    event.context.robots = {
      ...event.context.robots,
      rule: finalRule,
      indexable: event.context.robots?.indexable ?? !finalRule.includes('noindex'),
    }
    if (robotsConfig.header) {
      setRobotsHeader(finalRule)
    }
    const vmFile = vm?.type?.__file
    useHead({
      meta: [
        {
          'name': 'robots',
          'content': finalRule,
          'data-hint': import.meta.dev
            ? ['useRobotsRule', `.${vmFile
                ? vm.type?.__file?.split(devRootDir || '')[1] || ''
                : ''}`].filter(Boolean).join(',')
            : undefined,
        },
      ],
    }, {
      head,
    })
  }

  setRobotsRule(rule)
  return computed<RobotsValue | undefined>({
    set(val) {
      setRobotsRule(val)
    },
    get() {
      return event?.context?.robots?.rule
    },
  })
}
function useRobotsHeader() {
  const header = useResponseHeader('X-Robots-Tag')
  return (value: string) => {
    header.value = value
  }
}
