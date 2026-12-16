import { describe, expect, it } from 'vitest'
import { getBotInfo, isBotFromHeaders } from '../../src/util'

// Real user agents from Cloudflare zones, with the verified bot category
// Cloudflare reported for each. A detected bot carries Cloudflare's category
// beside its own, so a site can group bots the way Cloudflare does.
const cases: Array<[userAgent: string, name: string, category: string, verifiedBotCategory: string | undefined]> = [
  [
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'googlebot',
    'search-engine',
    'Search Engine Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36',
    'bingbot',
    'search-engine',
    'Search Engine Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; KeenableBot/1.0; +https://keenable.ai/bot)',
    'keenable',
    'search-engine',
    'Search Engine Crawler',
  ],
  [
    'LinkupBot/1.0 (LinkupBot for web indexing; https://linkup.so/bot; bot@linkup.so)',
    'linkup',
    'search-engine',
    'Search Engine Crawler',
  ],
  [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
    'applebot',
    'search-engine',
    'AI Search',
  ],
  [
    'Bravebot/1.0 (+https://search.brave.com/help/brave-search-crawler)',
    'brave',
    'search-engine',
    'AI Search',
  ],
  // OpenAI's three agents share openai.com, so each needs its own pattern.
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.4; +https://openai.com/gptbot)',
    'gpt',
    'ai',
    'AI Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
    'gpt',
    'ai',
    'AI Assistant',
  ],
  [
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot',
    'gpt',
    'ai',
    'Search Engine Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    'anthropic',
    'ai',
    'AI Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +claude-user@anthropic.com)',
    'anthropic',
    'ai',
    'AI Assistant',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GoogleOther) Chrome/158.0.8127.107 Safari/537.36',
    'googleother',
    'ai',
    'AI Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amazonbot/0.1; +https://developer.amazon.com/support/amazonbot) Chrome/119.0.6045.214 Safari/537.36',
    'amazon',
    'ai',
    'AI Crawler',
  ],
  [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ShapBot/0.1.0',
    'shap',
    'ai',
    'AI Search',
  ],
  // Meta's crawlers link facebook.com, and are no Facebook link preview.
  [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 (compatible; meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))',
    'meta-externalagent',
    'ai',
    'AI Crawler',
  ],
  [
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))',
    'meta-webindexer',
    'ai',
    'Page Preview',
  ],
  [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'facebook',
    'social',
    'Page Preview',
  ],
  [
    'TelegramBot (like TwitterBot)',
    'telegram',
    'social',
    'Page Preview',
  ],
  [
    'Slack-ImgProxy (+https://api.slack.com/robots)',
    'slack',
    'social',
    'Page Preview',
  ],
  [
    'Slackbot 1.0 (+https://api.slack.com/robots)',
    'slack',
    'social',
    'Webhooks',
  ],
  [
    'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
    'ahrefs',
    'seo',
    'Search Engine Optimization',
  ],
  [
    'Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)',
    'semrush',
    'seo',
    'Search Engine Optimization',
  ],
  [
    'Mozilla/5.0 (compatible; SemrushBot-SI/0.97; +http://www.semrush.com/bot.html)',
    'semrush',
    'seo',
    'AI Crawler',
  ],
  [
    'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
    'lighthouse',
    'seo',
    'Search Engine Optimization',
  ],
  // A bot Cloudflare does not verify has no verified category.
  [
    'Mozilla/5.0 (compatible; zgrab/0.x)',
    'zgrab',
    'security-scanner',
    undefined,
  ],
]

describe('cloudflare verified bot category', () => {
  it.each(cases)('%s', (userAgent, name, category, verifiedBotCategory) => {
    const result = isBotFromHeaders({ 'user-agent': userAgent })
    expect(result.data).toMatchObject({ botName: name, botCategory: category })
    expect(result.data?.verifiedBotCategory).toBe(verifiedBotCategory)
  })

  it('returns the verified category from getBotInfo', () => {
    expect(getBotInfo({ 'user-agent': 'Bravebot/1.0 (+https://search.brave.com/help/brave-search-crawler)' })).toMatchObject({ name: 'brave', category: 'search-engine', verifiedBotCategory: 'AI Search' })
  })
})
