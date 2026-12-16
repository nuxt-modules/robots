import type { BotCategory, BotName, VerifiedBotCategory } from '@nuxtjs/robots/util'
import type { RequestEvent } from 'nuxt/server'
import type { ComputedRef } from 'vue'

export type Arrayable<T> = T | T[]

/**
 * Robot directive presets with their corresponding values
 */
export interface RobotDirectives {
  /** Allows indexing and following links with maximum preview settings */
  'enabled': boolean
  /** Prevents indexing and following links */
  'disabled': boolean
  /** Allows search engines to index the page */
  'index': boolean
  /** Prevents search engines from indexing the page */
  'noindex': boolean
  /** Allows search engines to follow links on the page */
  'follow': boolean
  /** Prevents search engines from following links on the page */
  'nofollow': boolean
  /** Prevents all indexing and following (equivalent to noindex, nofollow) */
  'none': boolean
  /** Allows all indexing and following (equivalent to index, follow) */
  'all': boolean
  /** Prevents a text snippet or video preview in search results */
  'nosnippet': boolean
  /** Allows indexing of the page content when it is embedded in another page with an iframe, even with `noindex` */
  'indexifembedded': boolean
  /** Prevents search engines from offering a translation of the page in search results */
  'notranslate': boolean
  /** Prevents search engines from indexing images on the page */
  'noimageindex': boolean
  /** Non-standard: Requests AI crawlers not to use content for training */
  'noai': boolean
  /** Non-standard: Requests AI crawlers not to use images for training */
  'noimageai': boolean
  /** Controls the size of image previews in search results */
  'max-image-preview': 'none' | 'standard' | 'large'
  /** Controls the maximum text snippet length in search results (-1 for no limit) */
  'max-snippet': number
  /** Controls the maximum video preview length in seconds (-1 for no limit) */
  'max-video-preview': number
  /** Removes the page from search results after this date, in a format such as ISO 8601 (`2027-01-01`) */
  'unavailable_after': string
}

/**
 * Base type for robot directive values
 */
export type RobotsValue = boolean | string | Partial<RobotDirectives>

/** Minimal route rule shape consumed by {@link normaliseRobotsRouteRule}. */
export interface RobotsRouteRuleConfig {
  robots?: RobotsValue | {
    indexable?: boolean
    rule?: string
  }
}

/**
 * Content-Usage preference value (y = allow, n = disallow)
 * @see https://datatracker.ietf.org/doc/draft-ietf-aipref-vocab/
 */
export type ContentUsageValue = 'y' | 'n'

/**
 * Content-Signal preference value (yes = allow, no = disallow)
 * @see https://www.ietf.org/archive/id/draft-romm-aipref-contentsignals-00.html
 */
export type ContentSignalValue = 'yes' | 'no'

/**
 * Content-Usage categories (IETF aipref-vocab)
 * @see https://datatracker.ietf.org/doc/draft-ietf-aipref-vocab/08/
 */
export interface ContentUsagePreferences {
  /** AI Training: using content to change the learned parameters of a generative AI model */
  'train-ai'?: ContentUsageValue
  /** AI Use: using content as input to a generative AI model, when the user did not provide it directly */
  'ai-use'?: ContentUsageValue
  /** Search: using content in an application whose main purpose is to select content */
  'search'?: ContentUsageValue
  /** @deprecated Removed from the IETF vocabulary. Crawlers ignore it. */
  'bots'?: ContentUsageValue
  /** @deprecated Removed from the IETF vocabulary. Crawlers ignore it. Use `ai-use` instead. */
  'ai-output'?: ContentUsageValue
}

/**
 * Content-Signal categories (IETF aipref-contentsignals)
 * @see https://www.ietf.org/archive/id/draft-romm-aipref-contentsignals-00.html
 */
export interface ContentSignalPreferences {
  /** Search */
  'search'?: ContentSignalValue
  /** AI Input (RAG, grounding, generative AI search) */
  'ai-input'?: ContentSignalValue
  /** AI Training (training or fine-tuning models) */
  'ai-train'?: ContentSignalValue
}

export interface ParsedRobotsTxt {
  groups: RobotsGroupResolved[]
  sitemaps: string[]
  errors: string[]
  warnings: string[]
}

export type RobotsGroupInput = GoogleInput | YandexInput

// google is the base input
export interface GoogleInput {
  comment?: Arrayable<string>
  disallow?: Arrayable<string>
  allow?: Arrayable<string>
  userAgent?: Arrayable<string>
  contentUsage?: Arrayable<string> | Partial<ContentUsagePreferences>
  contentSignal?: Arrayable<string> | Partial<ContentSignalPreferences>
  // nuxt-simple-robots internals
  _skipI18n?: boolean
}

export interface YandexInput extends GoogleInput {
  cleanParam?: Arrayable<string>
}

export interface RobotsGroupResolved {
  comment: string[]
  disallow: string[]
  allow: string[]
  userAgent: string[]
  host?: string
  // yandex only
  cleanParam?: string[]
  // https://datatracker.ietf.org/doc/draft-ietf-aipref-attach/
  contentUsage?: string[]
  // https://contentsignals.org/
  contentSignal?: string[]
  /**
   * Lines from a merged robots.txt that Robots does not interpret, such as `Crawl-delay: 5`, and AI preference
   * lines that come before another user-agent line of the same group.
   * Each line is written back unchanged, under the user-agent line at `userAgentIndex`.
   * @see https://www.rfc-editor.org/rfc/rfc9309.html#section-2.2.4
   */
  otherRecords?: { userAgentIndex: number, line: string }[]
  // nuxt-simple-robots internals
  _skipI18n?: boolean
  /**
   * Set on a merged robots.txt group that names agents and has only AI preference lines.
   * The generated robots.txt writes the `*` Allow and Disallow rules into it.
   */
  _inheritWildcardRules?: boolean
  // runtime optimization
  _indexable?: boolean
  _rules?: { pattern: string, allow: boolean }[]
  _normalized?: boolean
}

export interface HookRobotsTxtContext<Event = RequestEvent> {
  robotsTxt: string
  e: Event
}

export interface HookRobotsConfigContext<Event = RequestEvent> extends ParsedRobotsTxt {
  event?: Event
  context: 'robots.txt' | 'init'
}

// Bot Detection Types
export interface BotDetectionContext {
  isBot: boolean
  userAgent?: string
  detectionMethod?: 'headers' | 'fingerprint'
  botName?: BotName
  botCategory?: BotCategory
  trusted?: boolean
  /** Cloudflare's verified bot category, for a bot Cloudflare verifies. */
  verifiedBotCategory?: VerifiedBotCategory
}

// Hook payload for fingerprinting bot detection events
export interface FingerprintingBotDetectedPayload {
  method: 'fingerprint'
  result: BotDetectionContext
  fingerprint: BotDetectionData
}

export interface FingerprintingErrorPayload {
  error: any
}

// Simplified bot info interface for composable API
export interface BotInfo {
  name?: BotName
  category?: BotCategory
  trusted?: boolean
  verifiedBotCategory?: VerifiedBotCategory
  method?: 'headers' | 'fingerprint'
}

// Options for useBotDetection composable
export interface UseBotDetectionOptions {
  fingerprint?: boolean
  onFingerprintError?: (error: Error) => void
  onFingerprintResult?: (result: BotDetectionContext | null) => void
}

// Return type for useBotDetection composable
export interface UseBotDetectionReturn {
  isBot: ComputedRef<boolean>
  botName: ComputedRef<BotName | undefined>
  botCategory: ComputedRef<BotCategory | undefined>
  /** Cloudflare's verified bot category, for a bot Cloudflare verifies. */
  verifiedBotCategory: ComputedRef<VerifiedBotCategory | undefined>
  trusted: ComputedRef<boolean | undefined>
  reset: () => void
}

export type NormalisedLocales = { code: string, iso?: string, domain?: string, domains?: string[], defaultForDomains?: string[] }[]
export interface AutoI18nConfig {
  multiDomainLocales?: boolean
  differentDomains?: boolean
  locales: NormalisedLocales
  defaultLocale: string
  strategy: 'prefix' | 'prefix_except_default' | 'prefix_and_default' | 'no_prefix'
  pages?: Record<string, Record<string, string | false>>
}

export interface RobotsContext {
  rule: string
  indexable: boolean
  debug?: { source: string, line?: string }
}

export interface NuxtRobotsRuntimeConfig {
  version: string
  debug: boolean
  credits: boolean
  groups: RobotsGroupResolved[]
  sitemap: string[]
  header: boolean
  contentSignalHeader?: string
  robotsEnabledValue: string
  robotsDisabledValue: string
  cacheControl: string | false
  botDetection: boolean
}

export interface BotDetectionData {
  isBot: boolean
  data?: {
    botName: BotName
    botCategory: BotCategory
    trusted: boolean
    verifiedBotCategory?: VerifiedBotCategory
  }
}

export interface PatternMapValue {
  botName: BotName
  botCategory: BotCategory
  trusted: boolean
  verifiedBotCategory?: VerifiedBotCategory
}
