/**
 * A list of bot user agents that may not be helpful for a site.
 *
 * @credits  yoast.com/robots.txt
 */
export const NonHelpfulBots = [
  'Nuclei',
  'WikiDo',
  'Riddler',
  'PetalBot',
  'Zoominfobot',
  'Go-http-client',
  // simplecrawler reads robots.txt with robots-parser, which matches this line by its `Node` prefix
  'Node/simplecrawler',
  'CazoodleBot',
  // https://moz.com/help/moz-procedures/crawlers/dotbot
  'dotbot',
  'Gigabot',
  'Barkrowler',
  'BLEXBot',
  'magpie-crawler',
]

/**
 * AI-related robots.txt product tokens for training, search, and user-directed retrieval.
 *
 * Blocking search and retrieval bots can reduce a site's visibility in AI-generated answers.
 * Robots.txt is also voluntary, and some user-triggered fetchers may ignore these directives.
 *
 * @see https://github.com/ai-robots-txt/ai.robots.txt
 */
export const AiBots = [
  // OpenAI
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  // Anthropic: https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  // legacy: Anthropic no longer documents these tokens. Kept so existing sites stay blocked.
  'Claude-Web',
  'anthropic-ai',
  // Google: https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers
  'Google-Extended',
  'Google-CloudVertexBot',
  // https://developers.google.com/crawling/docs/crawlers-fetchers/google-user-triggered-fetchers
  // Google says these user-triggered fetchers generally ignore robots.txt rules.
  'Google-GeminiNotebook',
  // legacy: Google supported this token until August 2026. Google-GeminiNotebook replaces it.
  'Google-NotebookLM',
  'Google-Agent',
  // Meta: https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
  'meta-externalagent',
  'meta-externalfetcher',
  'meta-webindexer',
  // legacy: Meta no longer documents this token. Kept so existing sites stay blocked.
  'FacebookBot',
  // Amazon
  'Amazonbot',
  'Amzn-SearchBot',
  'Amzn-User',
  'bedrockbot',
  // Apple
  'Applebot-Extended',
  // Perplexity
  'PerplexityBot',
  'Perplexity-User',
  // ByteDance
  'Bytespider',
  // Webz.io
  'omgili',
  'omgilibot',
  'Webzio-Extended',
  // Yandex
  'YandexAdditional',
  'YandexAdditionalBot',
  // Others
  'CCBot',
  'cohere-ai',
  'Diffbot',
  'ImagesiftBot',
  'MistralAI-User',
  'MistralAI-Index',
  'MistralAI-Training',
  'AI2Bot',
  'DuckAssistBot',
  'FirecrawlAgent',
  'ICC-Crawler',
  'SemrushBot-OCOB',
]

/**
 * Training crawlers and training opt-out tokens with documented operator support.
 * Keep this curated subset local. Check operator documentation before changing it.
 * Dedicated search and user-directed retrieval agents belong only in AiBots.
 * Google-Extended also controls Gemini grounding. CCBot supplies a shared web archive.
 */
export const AiTrainingBots = [
  // https://developers.openai.com/api/docs/bots
  'GPTBot',
  // https://privacy.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
  'ClaudeBot',
  // https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers#google-extended
  'Google-Extended',
  // https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
  'meta-externalagent',
  // https://developer.amazon.com/amazonbot
  // Amazon search and answers use Amzn-SearchBot and Amzn-User, which Amazon says are not used for training.
  'Amazonbot',
  // https://docs.mistral.ai/robots
  'MistralAI-Training',
  // https://support.apple.com/en-us/119829
  'Applebot-Extended',
  // https://commoncrawl.org/about
  'CCBot',
]
