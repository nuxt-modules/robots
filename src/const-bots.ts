/**
 * Bot Detection Constants
 *
 * This file contains all the bot patterns and categories for bot detection.
 * Separated from util.ts for better organization and easier maintenance.
 */

/**
 * Cloudflare's verified bot category, named exactly as Cloudflare names it
 * (the `verifiedBotCategory` field of its analytics). A bot Cloudflare does not
 * verify has none.
 */
export type VerifiedBotCategory
  = | 'Search Engine Crawler'
    | 'Search Engine Optimization'
    | 'AI Crawler'
    | 'AI Search'
    | 'AI Assistant'
    | 'Page Preview'
    | 'Security'
    | 'Monitoring & Analytics'
    | 'Advertising & Marketing'
    | 'Academic Research'
    | 'Accessibility'
    | 'Webhooks'
    | 'Other'
    | (string & Record<never, never>)

export interface BotPattern {
  pattern: string
  name: string
  secondaryPatterns?: string[]
  /** Cloudflare's verified bot category for this agent, when Cloudflare verifies it. */
  verifiedBotCategory?: VerifiedBotCategory
}

// Bot categories (what type of service/purpose the bot serves)
export type BotCategory = 'search-engine' | 'social' | 'seo' | 'ai' | 'generic' | 'automation' | 'http-tool' | 'security-scanner' | 'scraping'

// BotD fingerprinting types (extended from @fingerprintjs/botd)
export type BotKind
  = | 'awesomium'
    | 'cef'
    | 'cefsharp'
    | 'coachjs'
    | 'electron'
    | 'fminer'
    | 'geb'
    | 'nightmarejs'
    | 'phantomas'
    | 'phantomjs'
    | 'rhino'
    | 'selenium'
    | 'sequentum'
    | 'slimerjs'
    | 'webdriverio'
    | 'webdriver'
    | 'headless_chrome'
    | 'unknown'

// Bot names (specific bot identities) with autocomplete but allowing any string
export type BotName
  // Search engine bots
  = | 'googlebot'
    | 'bingbot'
    | 'yandexbot'
    | 'baiduspider'
    | 'duckduckbot'
    | 'yahoo'
    | 'applebot'
    | 'brave'
    | 'keenable'
    | 'linkup'
    | 'epochal'
    | 'unfragile'
    | 'exa'
    | 'qwant'
    | 'seznam'
    | 'coccoc'
    | 'desearch'
    | 'sofya'
  // Social media bots
    | 'telegram'
    | 'twitter'
    | 'facebook'
    | 'linkedin'
    | 'pinterest'
    | 'discord'
    | 'slack'
    | 'skype'
    | 'iframely'
    | 'google-image-proxy'
  // SEO bots
    | 'majestic12'
    | 'ahrefs'
    | 'semrush'
    | 'screaming-frog'
    | 'moz'
    | 'dataforseo'
    | 'lighthouse'
    | 'clearscope'
    | 'babbar'
  // AI bots
    | 'anthropic'
    | 'claude'
    | 'gpt'
    | 'google-extended'
    | 'applebot-extended'
    | 'bytespider'
    | 'diffbot'
    | 'google-news'
    | 'cohere'
    | 'commoncrawl'
    | 'perplexity'
    | 'meta-webindexer'
    | 'meta-externalagent'
    | 'googleother'
    | 'amazon'
    | 'petal'
    | 'river'
    | 'shap'
    | 'mistral'
    | 'duckassist'
  // HTTP tools
    | 'requests'
    | 'wget'
    | 'curl'
  // Security scanners
    | 'zgrab'
    | 'masscan'
    | 'nmap'
    | 'nikto'
    | 'wpscan'
  // Scraping tools
    | 'scrapy'
  // Automation tools
    | 'phantomjs'
    | 'headless-browser'
    | 'playwright'
    | 'selenium'
    | 'puppeteer'
  // Generic patterns
    | 'generic-bot'
    | 'generic-spider'
    | 'generic-crawler'
    | 'generic-scraper'
  // BotD fingerprinting types
    | BotKind
  // Allow any string while keeping autocomplete for known values
    | (string & Record<never, never>)

export interface BotCategoryDefinition {
  type: BotCategory
  bots: BotPattern[]
  trusted: boolean
}

/**
 * Maps BotD fingerprinting kinds to appropriate bot categories
 */
export function mapBotKindToCategory(botKind: BotKind): BotCategory {
  switch (botKind) {
    // Browser automation tools
    case 'selenium':
    case 'webdriver':
    case 'webdriverio':
    case 'phantomjs':
    case 'phantomas':
    case 'nightmarejs':
    case 'slimerjs':
      return 'automation'

    // Headless browsers
    case 'headless_chrome':
    case 'electron':
    case 'cef':
    case 'cefsharp':
      return 'automation'

    // Data collection/scraping tools
    case 'fminer':
    case 'sequentum':
    case 'geb':
      return 'scraping'

    // Security/testing tools
    case 'awesomium':
    case 'coachjs':
      return 'security-scanner'

    // Script engines
    case 'rhino':
      return 'automation'

    // Unknown/generic
    case 'unknown':
    default:
      return 'generic'
  }
}

export const KNOWN_SEARCH_BOTS: BotPattern[] = [
  {
    pattern: 'googlebot',
    name: 'googlebot',
    secondaryPatterns: ['google.com/bot.html'],
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'bingbot',
    name: 'bingbot',
    secondaryPatterns: ['msnbot'],
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'yandexbot',
    name: 'yandexbot',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'yandexrenderresourcesbot',
    name: 'yandexbot',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'baiduspider',
    name: 'baiduspider',
    secondaryPatterns: ['baidu.com'],
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'duckduckbot',
    name: 'duckduckbot',
    secondaryPatterns: ['duckduckgo.com'],
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'slurp',
    name: 'yahoo',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  // Cloudflare files Applebot and Brave Search as AI Search.
  {
    pattern: 'applebot',
    name: 'applebot',
    secondaryPatterns: ['apple.com/go/applebot'],
    verifiedBotCategory: 'AI Search',
  },
  {
    pattern: 'bravebot',
    name: 'brave',
    verifiedBotCategory: 'AI Search',
  },
  {
    pattern: 'keenablebot',
    name: 'keenable',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'linkupbot',
    name: 'linkup',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'epochal-search',
    name: 'epochal',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'unfragilebot',
    name: 'unfragile',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'exasearchbot',
    name: 'exa',
    secondaryPatterns: ['exauser'],
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'qwantbot',
    name: 'qwant',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'seznambot',
    name: 'seznam',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'coccocbot',
    name: 'coccoc',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'desearchbot',
    name: 'desearch',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'sofyabot',
    name: 'sofya',
    verifiedBotCategory: 'Search Engine Crawler',
  },
]

export const SOCIAL_BOTS: BotPattern[] = [
  // Before Twitter: Telegram's agent is "TelegramBot (like TwitterBot)", and
  // the first matching definition wins.
  {
    pattern: 'telegrambot',
    name: 'telegram',
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'twitterbot',
    name: 'twitter',
    secondaryPatterns: ['twitter'],
    verifiedBotCategory: 'Page Preview',
  },
  // Only Facebook's own preview agents: Meta's crawlers also link
  // developers.facebook.com, and they are no link preview.
  {
    pattern: 'facebookexternalhit',
    name: 'facebook',
    secondaryPatterns: ['facebookcatalog'],
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'linkedinbot',
    name: 'linkedin',
    secondaryPatterns: ['linkedin'],
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'pinterestbot',
    name: 'pinterest',
    secondaryPatterns: ['pinterest'],
  },
  {
    pattern: 'discordbot',
    name: 'discord',
    secondaryPatterns: ['discordapp'],
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'slack-imgproxy',
    name: 'slack',
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'slackbot-linkexpanding',
    name: 'slack',
  },
  // Slack's plain agent delivers webhooks, not previews.
  {
    pattern: 'slackbot',
    name: 'slack',
    verifiedBotCategory: 'Webhooks',
  },
  {
    pattern: 'skypeuripreview',
    name: 'skype',
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'iframely',
    name: 'iframely',
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'googleimageproxy',
    name: 'google-image-proxy',
    verifiedBotCategory: 'Page Preview',
  },
]

export const SEO_BOTS: BotPattern[] = [
  {
    pattern: 'mj12bot',
    name: 'majestic12',
    secondaryPatterns: ['majestic12.co.uk/bot'],
    verifiedBotCategory: 'Search Engine Optimization',
  },
  {
    pattern: 'ahrefsbot',
    name: 'ahrefs',
    secondaryPatterns: ['ahrefs.com'],
    verifiedBotCategory: 'Search Engine Optimization',
  },
  // SemrushBot-SI feeds Semrush's AI tools; Cloudflare files it as AI Crawler.
  {
    pattern: 'semrushbot-si',
    name: 'semrush',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'semrushbot',
    name: 'semrush',
    secondaryPatterns: ['semrush.com/bot'],
    verifiedBotCategory: 'Search Engine Optimization',
  },
  {
    pattern: 'screaming frog',
    name: 'screaming-frog',
    secondaryPatterns: ['screamingfrog.co.uk'],
  },
  {
    pattern: 'rogerbot',
    name: 'moz',
  },
  {
    pattern: 'dotbot',
    name: 'moz',
    verifiedBotCategory: 'Search Engine Optimization',
  },
  {
    pattern: 'dataforseobot',
    name: 'dataforseo',
    secondaryPatterns: ['dataforseo.com'],
    verifiedBotCategory: 'Search Engine Optimization',
  },
  {
    pattern: 'chrome-lighthouse',
    name: 'lighthouse',
    verifiedBotCategory: 'Search Engine Optimization',
  },
  {
    pattern: 'clearscopebot',
    name: 'clearscope',
    verifiedBotCategory: 'Search Engine Optimization',
  },
  {
    pattern: 'barkrowler',
    name: 'babbar',
    verifiedBotCategory: 'Search Engine Optimization',
  },
]

export const AI_BOTS: BotPattern[] = [
  // Specific agents first: they share anthropic.com or openai.com with the
  // broader entries below, and the first matching entry wins. Names stay the
  // ones those broader entries gave.
  {
    pattern: 'claudebot',
    name: 'anthropic',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'claude-user',
    name: 'anthropic',
    verifiedBotCategory: 'AI Assistant',
  },
  {
    pattern: 'claude-searchbot',
    name: 'anthropic',
    verifiedBotCategory: 'AI Search',
  },
  {
    pattern: 'chatgpt-user',
    name: 'gpt',
    verifiedBotCategory: 'AI Assistant',
  },
  {
    pattern: 'oai-searchbot',
    name: 'gpt',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'anthropic',
    name: 'anthropic',
  },
  {
    pattern: 'claude',
    name: 'claude',
  },
  {
    pattern: 'gptbot',
    name: 'gpt',
    secondaryPatterns: ['openai.com'],
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'google-extended',
    name: 'google-extended',
  },
  {
    pattern: 'applebot-extended',
    name: 'applebot-extended',
  },
  {
    pattern: 'bytespider',
    name: 'bytespider',
    verifiedBotCategory: 'Search Engine Crawler',
  },
  {
    pattern: 'diffbot',
    name: 'diffbot',
  },
  {
    pattern: 'googlebot-news',
    name: 'google-news',
  },
  {
    pattern: 'cohere',
    name: 'cohere',
    secondaryPatterns: ['cohere.com'],
  },
  {
    pattern: 'ccbot',
    name: 'commoncrawl',
    secondaryPatterns: ['commoncrawl.org'],
  },
  {
    pattern: 'perplexitybot',
    name: 'perplexity',
    secondaryPatterns: ['perplexity.ai'],
  },
  // https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
  {
    pattern: 'meta-webindexer',
    name: 'meta-webindexer',
    verifiedBotCategory: 'Page Preview',
  },
  {
    pattern: 'meta-externalagent',
    name: 'meta-externalagent',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'googleother',
    name: 'googleother',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'amazonbot',
    name: 'amazon',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'petalbot',
    name: 'petal',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'riverbot',
    name: 'river',
    verifiedBotCategory: 'AI Crawler',
  },
  {
    pattern: 'shapbot',
    name: 'shap',
    verifiedBotCategory: 'AI Search',
  },
  {
    pattern: 'mistralai-user',
    name: 'mistral',
    verifiedBotCategory: 'AI Assistant',
  },
  {
    pattern: 'duckassistbot',
    name: 'duckassist',
    verifiedBotCategory: 'AI Assistant',
  },
]

export const HTTP_TOOL_BOTS: BotPattern[] = [
  {
    pattern: 'python-requests',
    name: 'requests',
    secondaryPatterns: ['python'],
  },
  {
    pattern: 'wget',
    name: 'wget',
  },
  {
    pattern: 'curl',
    name: 'curl',
    secondaryPatterns: ['curl'],
  },
]

export const SECURITY_SCANNING_BOTS: BotPattern[] = [
  {
    pattern: 'zgrab',
    name: 'zgrab',
  },
  {
    pattern: 'masscan',
    name: 'masscan',
  },
  {
    pattern: 'nmap',
    name: 'nmap',
    secondaryPatterns: ['insecure.org'],
  },
  {
    pattern: 'nikto',
    name: 'nikto',
  },
  {
    pattern: 'wpscan',
    name: 'wpscan',
  },
]

export const SCRAPING_BOTS: BotPattern[] = [
  {
    pattern: 'scrapy',
    name: 'scrapy',
    secondaryPatterns: ['scrapy.org'],
  },
]

export const AUTOMATION_BOTS: BotPattern[] = [
  {
    pattern: 'phantomjs',
    name: 'phantomjs',
  },
  {
    pattern: 'headless',
    name: 'headless-browser',
  },
  {
    pattern: 'playwright',
    name: 'playwright',
  },
  {
    pattern: 'selenium',
    name: 'selenium',
    secondaryPatterns: ['webdriver'],
  },
  {
    pattern: 'puppeteer',
    name: 'puppeteer',
    secondaryPatterns: ['headless'],
  },
]

export const GENERIC_BOTS: BotPattern[] = [
  {
    pattern: 'bot',
    name: 'generic-bot',
  },
  {
    pattern: 'spider',
    name: 'generic-spider',
  },
  {
    pattern: 'crawler',
    name: 'generic-crawler',
  },
  {
    pattern: 'scraper',
    name: 'generic-scraper',
  },
]

export const BOT_MAP: BotCategoryDefinition[] = [
  {
    type: 'search-engine',
    bots: KNOWN_SEARCH_BOTS,
    trusted: true,
  },
  {
    type: 'social',
    bots: SOCIAL_BOTS,
    trusted: true,
  },
  {
    type: 'seo',
    bots: SEO_BOTS,
    trusted: true,
  },
  {
    type: 'ai',
    bots: AI_BOTS,
    trusted: true,
  },
  {
    type: 'generic',
    bots: GENERIC_BOTS,
    trusted: false,
  },
  {
    type: 'automation',
    bots: AUTOMATION_BOTS,
    trusted: false,
  },
  {
    type: 'http-tool',
    bots: HTTP_TOOL_BOTS,
    trusted: false,
  },
  {
    type: 'security-scanner',
    bots: SECURITY_SCANNING_BOTS,
    trusted: false,
  },
  {
    type: 'scraping',
    bots: SCRAPING_BOTS,
    trusted: false,
  },
] as const
