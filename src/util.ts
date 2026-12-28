import type { BotCategory, BotName } from './const-bots'
import type { BotDetectionContext, ParsedRobotsTxt, PatternMapValue, RobotsGroupInput, RobotsGroupResolved, RobotsRouteRuleConfig } from './runtime/types'
import { createDefu } from 'defu'
import { withoutLeadingSlash } from 'ufo'
import {
  AI_BOTS,
  AUTOMATION_BOTS,
  BOT_MAP,
  GENERIC_BOTS,
  HTTP_TOOL_BOTS,
  KNOWN_SEARCH_BOTS,
  SCRAPING_BOTS,
  SECURITY_SCANNING_BOTS,
  SEO_BOTS,
  SOCIAL_BOTS,
} from './const-bots.ts'
import { AiBots, NonHelpfulBots } from './const.ts'
import { matchDefaultBotTarget } from './generated-bot-matcher.ts'

export * from './const-bots.ts'
export { AiBots, NonHelpfulBots }

/** A response header can express one site-wide policy, without user-agent exceptions. */
export function resolveContentSignalHeader(groups: RobotsGroupInput[]): string | undefined {
  const permissions = new Map<string, string>()
  for (const input of groups) {
    const group = normalizeGroup(input)
    if (group.userAgent.length !== 1 || group.userAgent[0] !== '*')
      return
    const signals = group.contentSignal || []
    if (!signals.length)
      continue
    for (const line of signals) {
      for (const entry of line.split(',')) {
        const pair = entry.trim().match(/^(ai-train|search|ai-input)=(yes|no)$/)
        if (!pair || (permissions.has(pair[1]!) && permissions.get(pair[1]!) !== pair[2]))
          return
        permissions.set(pair[1]!, pair[2]!)
      }
    }
  }
  if (permissions.size)
    return [...permissions].map(([name, value]) => `${name}=${value}`).join(', ')
}

/**
 * Predefined robot directive values map
 */
export const ROBOT_DIRECTIVE_VALUES = {
  // Standard directives
  enabled: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  disabled: 'noindex, nofollow',
  index: 'index',
  noindex: 'noindex',
  follow: 'follow',
  nofollow: 'nofollow',
  none: 'none',
  all: 'all',
  // Google rules, see https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#directives
  nosnippet: 'nosnippet',
  indexifembedded: 'indexifembedded',
  notranslate: 'notranslate',
  noimageindex: 'noimageindex',
  // Non-standard directives (not part of official robots spec)
  noai: 'noai',
  noimageai: 'noimageai',
} as const

export function formatMaxImagePreview(value: 'none' | 'standard' | 'large'): string {
  return `max-image-preview:${value}`
}

export function formatMaxSnippet(value: number): string {
  return `max-snippet:${value}`
}

export function formatMaxVideoPreview(value: number): string {
  return `max-video-preview:${value}`
}

/**
 * We're going to read the robots.txt and extract any disallow or sitemaps rules from it.
 *
 * We're going to use the Google specification, the keys should be checked:
 *
 * - user-agent: identifies which crawler the rules apply to.
 * - allow: a URL path that may be crawled.
 * - disallow: a URL path that may not be crawled.
 * - sitemap: the complete URL of a sitemap.
 * - host: the host name of the site, this is optional non-standard directive.
 * - content-usage / content-signal: AI content usage preferences (IETF spec / Cloudflare implementation).
 *
 * @see https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt
 * @see https://github.com/google/robotstxt/blob/86d5836ba2d5a0b6b938ab49501be0e09d9c276c/robots.cc#L714C1-L720C2
 */
export function parseRobotsTxt(s: string): ParsedRobotsTxt {
  // then we'll extract the disallow and sitemap rules
  const groups: RobotsGroupResolved[] = []
  const sitemaps: string[] = []
  const errors: string[] = []
  const warnings: string[] = []
  let createNewGroup = false
  // AI preference lines since the last user-agent line, in a group with no allow or disallow rule yet
  let pendingPreferences: { field: 'contentUsage' | 'contentSignal', directive: string, val: string, ln: number, valueIndex: number, recordIndex: number }[] = []
  let currentGroup: RobotsGroupResolved = {
    comment: [], // comments are too hard to parse in a logical order, we'll just omit them
    disallow: [],
    allow: [],
    userAgent: [],
    contentUsage: [],
    contentSignal: [],
  }
  let ln = -1
  // read the contents
  for (const _line of s.split('\n')) {
    ln++
    const [preComment] = _line.split('#').map(s => s.trim())
    const line = String(preComment)
    const sepIndex = line.indexOf(':')
    // may not exist for comments
    if (sepIndex === -1)
      continue
    // get the rule, pop before the first :
    const rule = line.substring(0, sepIndex).trim().toLowerCase()
    const val = line.substring(sepIndex + 1).trim()

    switch (rule) {
      case 'user-agent':
      case 'useragent':
      case 'user agent':
        if (createNewGroup) {
          groups.push({
            ...currentGroup,
          })
          currentGroup = {
            comment: [],
            disallow: [],
            allow: [],
            userAgent: [],
            contentUsage: [],
            contentSignal: [],
          } as RobotsGroupResolved
          createNewGroup = false
        }
        else if (pendingPreferences.length) {
          // another user-agent line follows the preference lines: keep them under their own user-agent line,
          // as for other records, so they do not apply to this agent too
          const userAgentIndex = currentGroup.userAgent.length - 1
          currentGroup.otherRecords = currentGroup.otherRecords || []
          // splice from the end, so the earlier indexes stay valid
          for (const pref of [...pendingPreferences].reverse()) {
            currentGroup[pref.field]!.splice(pref.valueIndex, 1)
            currentGroup.otherRecords.splice(pref.recordIndex, 0, { userAgentIndex, line: `${pref.directive}: ${pref.val}` })
          }
          for (const pref of pendingPreferences)
            warnings.push(`L${pref.ln}: ${pref.directive} sits between the user-agent lines "${currentGroup.userAgent[userAgentIndex]}" and "${val}". Crawlers that read only Allow and Disallow rules join them into one group.`)
        }
        pendingPreferences = []
        currentGroup.userAgent.push(val)
        break
      case 'allow':
        currentGroup.allow.push(val)
        createNewGroup = true
        break
      case 'disallow':
      case 'dissallow':
      case 'dissalow':
      case 'disalow':
      case 'diasllow':
      case 'disallaw':
        currentGroup.disallow.push(val)
        createNewGroup = true
        break
      case 'sitemap':
      case 'site-map':
        sitemaps.push(val)
        break
      case 'host':
        currentGroup.host = val
        break
      case 'clean-param':
        if (currentGroup.userAgent.some(u => u.toLowerCase().includes('yandex'))) {
          currentGroup.cleanParam = currentGroup.cleanParam || []
          currentGroup.cleanParam.push(val)
        }
        else {
          errors.push(`L${ln}: Clean-param directive is only when targeting Yandex user agent.`)
        }
        break
      case 'content-usage':
      case 'content-signal': {
        const isContentUsage = rule === 'content-usage'
        const field = isContentUsage
          ? 'contentUsage'
          : 'contentSignal'
        currentGroup[field] = currentGroup[field] || []
        currentGroup[field].push(val)
        if (!createNewGroup && currentGroup.userAgent.length) {
          pendingPreferences.push({
            field,
            directive: isContentUsage
              ? 'Content-Usage'
              : 'Content-Signal',
            val,
            ln,
            valueIndex: currentGroup[field].length - 1,
            recordIndex: currentGroup.otherRecords?.length || 0,
          })
        }
        break
      }
      default:
        // RFC 9309 2.2.4: crawlers may read other records, such as Crawl-delay, so keep them under the user-agent line they follow
        if (currentGroup.userAgent.length) {
          currentGroup.otherRecords = currentGroup.otherRecords || []
          currentGroup.otherRecords.push({
            userAgentIndex: currentGroup.userAgent.length - 1,
            line: `${line.substring(0, sepIndex).trim()}: ${val}`,
          })
          warnings.push(`L${ln}: Unknown directive ${rule}. Robots does not interpret it.`)
        }
        else {
          errors.push(`L${ln}: Unknown directive ${rule} `)
        }
        break
    }
  }
  // push final stack
  groups.push({
    ...currentGroup,
  })
  return {
    groups,
    sitemaps,
    errors,
    warnings,
  }
}

/**
 * Content-Usage categories from the IETF aipref vocabulary.
 * @see https://datatracker.ietf.org/doc/draft-ietf-aipref-vocab/08/
 */
const CONTENT_USAGE_CATEGORIES = ['train-ai', 'ai-use', 'search']
/** Categories that earlier drafts defined. Compliant crawlers ignore them, so they warn instead of fail. */
const CONTENT_USAGE_REMOVED_CATEGORIES = new Map<string, string>([
  ['bots', `Valid categories: ${CONTENT_USAGE_CATEGORIES.join(', ')}.`],
  ['ai-output', 'Use "ai-use" instead.'],
])

function validateContentPreferenceRules(rules: string[], directiveName: string, validCategories: string[], validValues: string[], example: string, errors: string[], warnings: string[] = [], removedCategories = new Map<string, string>()) {
  rules.forEach((rule) => {
    if (rule === '') {
      errors.push(`${directiveName} rule cannot be empty.`)
      return
    }

    // Format can be: "preference" or "/path preference"
    const parts = rule.trim().split(/\s+/)

    const validatePreferences = (preferences: string[]) => {
      preferences.forEach((pref) => {
        const [category, value] = pref.split('=').map(s => s.trim())
        const removed = removedCategories.get(category || '')
        if (removed) {
          warnings.push(`${directiveName} category "${category}" is no longer in the IETF vocabulary. Crawlers ignore it. ${removed}`)
        }
        else if (!validCategories.includes(category || '')) {
          errors.push(`${directiveName} category "${category}" is invalid. Valid categories: ${validCategories.join(', ')}.`)
        }
        if (!validValues.includes(value || '')) {
          errors.push(`${directiveName} value "${value}" for "${category}" is invalid. Valid values: ${validValues.join(', ')}.`)
        }
      })
    }

    if (parts.length === 1) {
      // Global preference like "bots=y" or "train-ai=n"
      if (!parts[0]?.includes('=')) {
        errors.push(`${directiveName} rule "${rule}" must contain a preference assignment (e.g., "${example}").`)
        return
      }

      // Validate category and value
      validatePreferences(parts[0].split(',').map(p => p.trim()))
    }
    else if (parts.length >= 2) {
      const firstPart = parts[0]
      // Check if first part is a preference (contains =) vs a path (starts with /)
      // This handles comma-separated values with spaces like "search=y, train-ai=n"
      if (firstPart?.includes('=')) {
        // Global preferences with spaces around commas - validate each preference
        const allPreferences = rule.split(',').map(p => p.trim())
        allPreferences.forEach((pref) => {
          if (!pref.includes('=')) {
            errors.push(`${directiveName} rule "${pref}" must contain a preference assignment (e.g., "${example}").`)
            return
          }
          validatePreferences([pref])
        })
      }
      else {
        // Path-specific preference like "/path train-ai=n"
        const path = firstPart
        const preference = parts.slice(1).join(' ')

        if (!path?.startsWith('/')) {
          errors.push(`${directiveName} path "${path}" must start with a \`/\`.`)
        }
        if (!preference.includes('=')) {
          errors.push(`${directiveName} preference "${preference}" must contain an assignment (e.g., "${example}").`)
        }
        else {
          // Validate category and value in path-specific rules
          validatePreferences(preference.split(',').map(p => p.trim()))
        }
      }
    }
  })
}

function validateGroupRules(group: ParsedRobotsTxt['groups'][number], errors: string[], warnings: string[]) {
  const toCheck = ['allow', 'disallow']
  toCheck.forEach((key) => {
    (group[key as keyof typeof group] as string[] || []).filter((rule) => {
      if (rule === '')
        return true
      if (!rule.startsWith('/') && !rule.startsWith('*')) {
        errors.push(`Disallow rule "${rule}" must start with a \`/\` or be a \`*\`.`)
        return false
      }
      if (key === 'disallow' && (rule === '/api' || rule === '/api/')) {
        warnings.push(`Disallow rule "${rule}" blocks API routes which may prevent crawlers from functioning correctly (e.g. sitemaps, OG image generation).`)
      }
      return true
    })
  })

  const { contentUsage, contentSignal } = preferenceLines(group)
  if (contentUsage.length) {
    validateContentPreferenceRules(contentUsage, 'Content-Usage', CONTENT_USAGE_CATEGORIES, ['y', 'n'], 'train-ai=n', errors, warnings, CONTENT_USAGE_REMOVED_CATEGORIES)
  }

  if (contentSignal.length) {
    validateContentPreferenceRules(contentSignal, 'Content-Signal', ['search', 'ai-input', 'ai-train'], ['yes', 'no'], 'ai-train=no', errors)
  }
}

// the parser writes a kept preference line as `Directive: value`
const PREFERENCE_RECORD_RE = /^(content-usage|content-signal): (.*)$/i

/** The AI preference values of a group, with those kept under an earlier user-agent line. */
function preferenceLines(group: ParsedRobotsTxt['groups'][number]): { contentUsage: string[], contentSignal: string[] } {
  const contentUsage = Array.from(group.contentUsage || [])
  const contentSignal = Array.from(group.contentSignal || [])
  for (const record of group.otherRecords || []) {
    const match = record.line.match(PREFERENCE_RECORD_RE)
    if (match?.[1]!.toLowerCase() === 'content-usage')
      contentUsage.push(match[2]!)
    else if (match)
      contentSignal.push(match[2]!)
  }
  return { contentUsage, contentSignal }
}

function hasPreferenceLines(group: ParsedRobotsTxt['groups'][number]): boolean {
  const { contentUsage, contentSignal } = preferenceLines(group)
  return contentUsage.length > 0 || contentSignal.length > 0
}

function matches(pattern: string, path: string): boolean {
  const pathLength = path.length
  const patternLength = pattern.length
  const matchingLengths: number[] = Array.from({ length: pathLength + 1 }).fill(0) as number[]
  let numMatchingLengths = 1

  let p = 0
  while (p < patternLength) {
    if (pattern[p] === '$' && p + 1 === patternLength) {
      return matchingLengths[numMatchingLengths - 1] === pathLength
    }

    if (pattern[p] === '*') {
      // @ts-expect-error untyped
      numMatchingLengths = pathLength - matchingLengths[0] + 1
      for (let i = 1; i < numMatchingLengths; i++) {
        // @ts-expect-error untyped
        matchingLengths[i] = matchingLengths[i - 1] + 1
      }
    }
    else {
      let numMatches = 0
      for (let i = 0; i < numMatchingLengths; i++) {
        const matchLength = matchingLengths[i] as number
        if (matchLength < pathLength && path[matchLength] === pattern[p]) {
          matchingLengths[numMatches++] = matchLength + 1
        }
      }
      if (numMatches === 0) {
        return false
      }
      numMatchingLengths = numMatches
    }
    p++
  }

  return true
}
const NEEDS_ESCAPE_RE = /[\u0080-\uFFFF]|%[0-9a-f]{2}/i
const PERCENT_ESCAPE_RE = /%[0-9a-f]{2}/gi

/**
 * Normalise a robots.txt path or pattern for comparison (RFC 9309 2.2.2): percent-encode
 * non-ASCII characters and upper-case existing escapes, as Google's reference parser does.
 */
export function escapeRobotsPath(path: string): string {
  if (!NEEDS_ESCAPE_RE.test(path))
    return path
  let escaped = ''
  for (const char of path) {
    if (char.codePointAt(0)! <= 0x7F) {
      escaped += char
      continue
    }
    try {
      escaped += encodeURIComponent(char)
    }
    catch {
      // a lone surrogate has no UTF-8 form
      escaped += char
    }
  }
  return escaped.replace(PERCENT_ESCAPE_RE, s => s.toUpperCase())
}

export function matchPathToRule(path: string, _rules: Required<RobotsGroupResolved>['_rules'], escape = true): Required<RobotsGroupResolved>['_rules'][number] | null {
  let matchedRule: Required<RobotsGroupResolved>['_rules'][number] | null = null
  let matchedLength = -1

  const target = escape
    ? escapeRobotsPath(path)
    : path
  const rules = _rules.filter(Boolean) // filter out empty line such as Disallow:
  for (const rule of rules) {
    const pattern = escape
      ? escapeRobotsPath(rule.pattern)
      : rule.pattern
    if (!matches(pattern, target))
      continue
    // longest pattern wins; on a tie the allow rule wins
    if (pattern.length > matchedLength || (pattern.length === matchedLength && rule.allow && !matchedRule!.allow)) {
      matchedRule = rule
      matchedLength = pattern.length
    }
  }

  return matchedRule
}

function resolveGroup(group: RobotsGroupInput | RobotsGroupResolved): RobotsGroupResolved {
  return (group as RobotsGroupResolved)._rules
    ? group as RobotsGroupResolved
    : normalizeGroup(group)
}

/**
 * The rules of the groups combined, as the served robots.txt writes them. A group with only
 * AI preference lines also carries the `*` rules that `generateRobotsTxt` writes into it.
 */
function combinedRules(groups: RobotsGroupResolved[], allGroups: RobotsGroupResolved[]): Required<RobotsGroupResolved>['_rules'] {
  return groups.flatMap((g) => {
    const inherited = inheritedWildcardRules(g, allGroups)
    return [
      ...(g._rules || []),
      ...inherited.disallow.map(pattern => ({ pattern, allow: false })),
      ...inherited.allow.map(pattern => ({ pattern, allow: true })),
    ]
  })
}

// RFC 9309 2.2.1 allows only letters, `_` and `-` in a product token. Digits are kept too,
// because real tokens such as `AI2Bot` and `MJ12bot` use them.
const PRODUCT_TOKEN_RE = /^[\w-]+$/
// a version or a `*` after a group's token, as in `Googlebot/2.1` and `Googlebot*`
const GROUP_TOKEN_SUFFIX_RE = /(?:\/[\d.]*|\*)$/
// a user agent segment that is a product (`Googlebot/2.1`) or a bare token (`Bytespider`)
const PRODUCT_SEGMENT_RE = /^([\w-]+)(?:\/.*)?$/
const USER_AGENT_SEPARATOR_RE = /[\s();,]+/

/**
 * Crawlers that also obey a second robots.txt token when no group names their own token.
 *
 * @see https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers
 */
const SECONDARY_PRODUCT_TOKENS: Record<string, string> = {
  'googlebot-image': 'googlebot',
  'googlebot-video': 'googlebot',
  'googlebot-news': 'googlebot',
  'google-inspectiontool': 'googlebot',
  'google-cloudvertexbot': 'googlebot',
  'googleother-image': 'googleother',
  'googleother-video': 'googleother',
}

/**
 * The second robots.txt token a crawler obeys when no group names its own token. Every Yandex
 * crawler obeys `Yandex`, and a group naming the crawler itself wins.
 *
 * @see https://yandex.com/support/webmaster/en/controlling-robot/robots-txt
 */
function secondaryProductToken(token: string): string | undefined {
  if (token !== 'yandex' && token.startsWith('yandex'))
    return 'yandex'
  return SECONDARY_PRODUCT_TOKENS[token]
}

/**
 * The family tokens of a hyphenated crawler token, nearest first: `a-b-c` gives `a-b`, then `a`.
 * Google lists every token its crawlers obey, so a Google token has no family tokens here.
 * That keeps `Google-InspectionTool` away from a `Google` group.
 */
function familyProductTokens(token: string): string[] {
  if (token.includes('google'))
    return []
  const family: string[] = []
  for (let i = token.lastIndexOf('-'); i > 0; i = token.lastIndexOf('-', i - 1))
    family.push(token.slice(0, i))
  return family
}

/**
 * Whether a group's `User-agent` value names an agent. As in Google's parser, a version or a
 * `*` after the token is ignored, so `Googlebot/2.1` and `Googlebot*` name `googlebot`, and the
 * token must equal one of the agent's product tokens, ignoring case. Google's parser also cuts
 * any other value down to its leading token. This function instead looks for such a value,
 * like `Node/simplecrawler`, in the whole User-Agent header, so it does not name every `node` client.
 *
 * @see https://github.com/google/robotstxt/blob/master/robots.cc (`RobotsMatcher::ExtractUserAgent`)
 */
function namesAgent(groupUserAgent: string, tokens: string[], header: string): boolean {
  const value = groupUserAgent.trim().replace(GROUP_TOKEN_SUFFIX_RE, '').toLowerCase()
  if (!value)
    return false
  return PRODUCT_TOKEN_RE.test(value)
    ? tokens.includes(value)
    : header.includes(value)
}

/**
 * The product tokens a User-Agent header carries, lower-cased: each `Name/version` product
 * and each bare token in a comment, such as `Googlebot` in
 * `Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)`.
 * URLs and emails are not tokens, so `google` in that URL names nothing.
 */
function userAgentProductTokens(userAgent: string): string[] {
  const tokens: string[] = []
  for (const segment of userAgent.split(USER_AGENT_SEPARATOR_RE)) {
    const token = PRODUCT_SEGMENT_RE.exec(segment)?.[1]
    if (token)
      tokens.push(token.toLowerCase())
  }
  return tokens
}

/**
 * The robots.txt rule deciding a path for a user agent, or `null` when no rule matches.
 *
 * A group names the agent when one of its tokens equals a product token of the User-Agent
 * header, ignoring case (RFC 9309 2.2.1). `Google` does not name `Googlebot`. The groups naming
 * the agent are combined. When none does, a crawler with a second token in Google's crawler
 * list uses the groups naming that token, so `Googlebot-Image` obeys `Googlebot`. Yandex
 * crawlers obey `Yandex` the same way. Other hyphenated tokens then obey their family token, so
 * `DuckDuckBot-Https` obeys `DuckDuckBot`. The `*` groups are combined and apply only when no group names the agent. The agent never reads
 * the other groups.
 *
 * Google's parser takes the crawler's token from the crawler itself. This function reads it
 * from the User-Agent header instead.
 *
 * @see https://www.rfc-editor.org/rfc/rfc9309#section-2.2.1
 * @see https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt#order-of-precedence-for-user-agents
 */
export function matchRobotsTxtRule(
  groups: (RobotsGroupInput | RobotsGroupResolved)[],
  path: string,
  userAgent?: string,
  options?: { skipRootDisallow?: boolean },
): { allow: boolean, line: string } | null {
  const resolved = groups.map(resolveGroup)
  const header = userAgent?.toLowerCase() || ''
  const agentTokens = userAgentProductTokens(header)
  const naming = (tokens: string[], phraseHeader = '') => resolved.filter(g => g.userAgent.some(ua => namesAgent(ua, tokens, phraseHeader)))
  const secondaryTokens = agentTokens.map(secondaryProductToken).filter((t): t is string => !!t)
  const wildcard = resolved.filter(g => g.userAgent.includes('*'))
  const applicable = (rules: Required<RobotsGroupResolved>['_rules']) => options?.skipRootDisallow
    ? rules.filter(r => r.pattern !== '/')
    : rules
  const toMatch = (rule: { pattern: string, allow: boolean }) => ({
    allow: rule.allow,
    line: `${rule.allow ? 'Allow' : 'Disallow'}: ${rule.pattern}`,
  })

  // the agent's own groups first, so `Googlebot-Image` over `Googlebot`
  let own = header
    ? naming(agentTokens, header)
    : []
  if (!own.length)
    own = naming(secondaryTokens)
  // then the family groups, nearest first, so `DuckDuckBot-Https` obeys `DuckDuckBot`
  const families = agentTokens.map(familyProductTokens)
  for (let depth = 0; !own.length && families.some(f => f.length > depth); depth++)
    own = naming(families.map(f => f[depth]).filter((t): t is string => !!t))
  if (!own.length)
    own = wildcard
  const rule = matchPathToRule(path, applicable(combinedRules(own, resolved)))
  return rule
    ? toMatch(rule)
    : null
}

/**
 * Whether the `*` groups block the whole site: one of them has `Disallow: /`, and the
 * combined `*` rules still disallow the root. Rules that allow the root back, such as
 * `Disallow: /` + `Allow: /$`, leave the site indexable.
 */
export function wildcardBlocksAllPaths(groups: (RobotsGroupInput | RobotsGroupResolved)[]): boolean {
  // read `disallow` / `allow` rather than `_rules`, which is stale once a group is edited after normalising
  const wildcard = groups.filter(g => asArray(g.userAgent).includes('*'))
  if (!wildcard.some(g => asArray(g.disallow).includes('/')))
    return false
  const rules = wildcard.flatMap(g => [
    ...asArray(g.disallow).filter(Boolean).map((pattern: string) => ({ pattern, allow: false })),
    ...asArray(g.allow).filter(Boolean).map((pattern: string) => ({ pattern, allow: true })),
  ])
  return matchPathToRule('/', rules)?.allow === false
}

export function validateRobots(robotsTxt: ParsedRobotsTxt) {
  // 1. check that the include / exclude is either empty or starts with a slash OR a wildcard
  robotsTxt.groups = robotsTxt.groups.filter((group) => {
    if (!group.allow.length && !group.disallow.length && hasPreferenceLines(group)) {
      // AI preference lines are group rules too (draft-ietf-aipref-attach), so keep the group
      if (!group.userAgent.includes('*')) {
        // RFC 9309 2.2.1: a crawler obeys only the groups naming it, so this group would allow every path
        group._inheritWildcardRules = true
        robotsTxt.warnings.push(`Group "${group.userAgent.join(', ')}" has only AI preference lines. These user agents follow the "*" Allow and Disallow rules, unless another group with rules names them.`)
      }
    }
    else if (!group.allow.length && !group.disallow.length) {
      robotsTxt.errors.push(`Group "${group.userAgent.join(', ')}" has no allow or disallow rules. You must provide one of either.`)
      return false
    }
    validateGroupRules(group, robotsTxt.errors, robotsTxt.warnings)
    return true
  })
  return robotsTxt
}

export function asArray(v: any) {
  return typeof v === 'undefined'
    ? []
    : (Array.isArray(v)
        ? v
        : [v])
}

/**
 * Convert ContentUsagePreferences object to string format
 */
function contentUsageToString(prefs: Record<string, string>): string {
  return Object.entries(prefs)
    .filter(([_, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${value}`)
    .join(', ')
}

/**
 * Normalize contentUsage/contentSignal to string array format
 */
function normalizeContentPreferences(value: any): string[] {
  if (!value)
    return []

  // If it's already an array of strings, filter and return
  if (Array.isArray(value))
    return value.filter(rule => Boolean(rule))

  // If it's an object (ContentUsagePreferences or ContentSignalPreferences)
  if (typeof value === 'object' && !Array.isArray(value)) {
    const str = contentUsageToString(value)
    return str
      ? [str]
      : []
  }

  // If it's a single string
  if (typeof value === 'string') {
    return value
      ? [value]
      : []
  }

  return []
}

export function normalizeGroup(group: RobotsGroupInput | RobotsGroupResolved): RobotsGroupResolved {
  // quick renormalization check
  if ((group as RobotsGroupResolved)._normalized) {
    const resolvedGroup = group as RobotsGroupResolved
    const disallow = asArray(resolvedGroup.disallow) // we can have empty disallow
    resolvedGroup._indexable = !disallow.includes('/')
    resolvedGroup._rules = [
      ...resolvedGroup.disallow.filter(Boolean).map(r => ({ pattern: r, allow: false })),
      ...resolvedGroup.allow.map(r => ({ pattern: r, allow: true })),
    ]
    return resolvedGroup
  }
  const disallow = asArray(group.disallow) // we can have empty disallow
  const allow = asArray(group.allow).filter(rule => Boolean(rule))
  const contentUsage = normalizeContentPreferences(group.contentUsage)
  const contentSignal = normalizeContentPreferences(group.contentSignal)
  return {
    ...group,
    comment: asArray(group.comment),
    userAgent: group.userAgent
      ? asArray(group.userAgent)
      : ['*'],
    disallow,
    allow,
    contentUsage,
    contentSignal,
    _indexable: !disallow.includes('/'),
    _rules: [
      ...disallow.filter(Boolean).map(r => ({ pattern: r, allow: false })),
      ...allow.map(r => ({ pattern: r, allow: true })),
    ],
    _normalized: true,
  } as RobotsGroupResolved
}

function hasCrawlRules(group: RobotsGroupResolved): boolean {
  return (group.allow || []).some(Boolean) || (group.disallow || []).length > 0
}

/**
 * The Allow and Disallow rules to write into a robots.txt group with only AI preference lines.
 *
 * A crawler obeys only the groups naming it (RFC 9309 2.2.1), so such a group allows every path.
 * The page decision gives these agents the `*` rules, so the served group gets the combined `*` rules too.
 * Nothing is written when another group with rules names one of its agents, as the crawler combines those groups.
 */
function inheritedWildcardRules(group: RobotsGroupResolved, groups: RobotsGroupResolved[]): { allow: string[], disallow: string[] } {
  const none = { allow: [], disallow: [] }
  if (!group._inheritWildcardRules || hasCrawlRules(group) || group.userAgent.includes('*'))
    return none
  const agents = group.userAgent.map(ua => ua.toLowerCase())
  if (groups.some(g => g !== group && hasCrawlRules(g) && g.userAgent.some(ua => agents.includes(ua.toLowerCase()))))
    return none
  const wildcard = groups.filter(g => g.userAgent.includes('*'))
  return {
    allow: [
      ...new Set(wildcard.flatMap(g => g.allow || []).filter(Boolean)),
    ],
    disallow: [
      ...new Set(wildcard.flatMap(g => g.disallow || []).filter(Boolean)),
    ],
  }
}

export function generateRobotsTxt({ groups, sitemaps }: { groups: RobotsGroupResolved[], sitemaps: string[] }): string {
  // iterate over the groups
  const lines: string[] = []
  for (const group of groups) {
    const inherited = inheritedWildcardRules(group, groups)
    // add the comments
    for (const comment of group.comment || [])
      lines.push(`# ${comment}`)
    // add the user agent, with any record Robots does not interpret under the line it followed
    const userAgents = group.userAgent || ['*']
    userAgents.forEach((userAgent, i) => {
      lines.push(`User-agent: ${userAgent}`)
      for (const record of group.otherRecords || []) {
        if (Math.min(record.userAgentIndex, userAgents.length - 1) === i)
          lines.push(record.line)
      }
    })

    // add the allow rules
    for (const allow of [
      ...(group.allow || []),
      ...inherited.allow,
    ])
      lines.push(`Allow: ${allow}`)

    // add the disallow rules
    for (const disallow of [
      ...(group.disallow || []),
      ...inherited.disallow,
    ])
      lines.push(`Disallow: ${disallow}`)

    // yandex only (see https://yandex.com/support/webmaster/robot-workings/clean-param.html)
    for (const cleanParam of group.cleanParam || [])
      lines.push(`Clean-param: ${cleanParam}`)

    // AI preferences - IETF aipref-vocab
    // See: https://datatracker.ietf.org/doc/draft-ietf-aipref-attach/
    for (const contentUsage of group.contentUsage || [])
      lines.push(`Content-Usage: ${contentUsage}`)

    // AI preferences - IETF aipref-contentsignals
    // See: https://www.ietf.org/archive/id/draft-romm-aipref-contentsignals-00.html
    for (const contentSignal of group.contentSignal || [])
      lines.push(`Content-Signal: ${contentSignal}`)

    lines.push('') // seperator
  }
  // add sitemaps
  for (const sitemap of sitemaps)
    lines.push(`Sitemap: ${sitemap}`)

  return lines.join('\n')
}

const merger = createDefu((obj, key, value) => {
  // merge arrays using a set
  if (Array.isArray(obj[key]) && Array.isArray(value)) {
    // @ts-expect-error untyped
    obj[key] = Array.from(new Set([
      ...obj[key],
      ...value,
    ]))
  }
  return obj[key]
})

export function mergeOnKey<T extends Record<string, any>, K extends keyof T>(arr: T[], key: K) {
  const res: Record<string, T> = {}
  arr.forEach((item) => {
    const k = item[key] as string
    res[k] = merger(res[k] || {}, item) as T
  })
  return Object.values(res)
}

export function isInternalRoute(_path: string) {
  const path = withoutLeadingSlash(_path)
  // exclude things like cgi-bin, .well-known, etc.
  if (path.startsWith('.') || path.startsWith('_'))
    return true
  if (path.startsWith('cgi-bin') || path.startsWith('cdn-cgi') || path.startsWith('api'))
    return true
  const lastSegment = path.split('/').pop() || path
  return lastSegment.includes('.') || path.startsWith('@')
}

export {
  AI_BOTS,
  AUTOMATION_BOTS,
  GENERIC_BOTS,
  HTTP_TOOL_BOTS,
  KNOWN_SEARCH_BOTS,
  SCRAPING_BOTS,
  SECURITY_SCANNING_BOTS,
  SEO_BOTS,
  SOCIAL_BOTS,
}

export type * from './runtime/types'

// Create pattern map for bot detection
export function createPatternMap(): Map<string, PatternMapValue> {
  const patternMap = new Map()
  for (const def of BOT_MAP) {
    for (const bot of def.bots) {
      const patterns = [
        bot.pattern,
        ...(bot.secondaryPatterns || []),
      ]
      for (const pattern of patterns) {
        patternMap.set(pattern.toLowerCase(), {
          botName: bot.name as BotName,
          botCategory: def.type,
          trusted: def.trusted,
        })
      }
    }
  }
  return patternMap
}

function readUserAgent(headers: Headers | Record<string, string | string[] | undefined>): string | undefined {
  if (headers instanceof Headers)
    return headers.get('user-agent') || undefined
  const value = headers['user-agent'] ?? headers[Object.keys(headers).find(key => key.toLowerCase() === 'user-agent') || '']
  return Array.isArray(value)
    ? value[0]
    : value
}

/**
 * Detects bots based on HTTP headers analysis
 * @param headers - HTTP headers object (similar to h3's getHeaders result)
 * @param patternMap - Optional precomputed pattern map for performance optimization
 * @returns Bot detection result with type, name, and trust level
 */
export function isBotFromHeaders(
  headers: Headers | Record<string, string | string[] | undefined>,
  patternMap?: Map<string, PatternMapValue>,
): {
  isBot: boolean
  data?: {
    botName: BotName
    botCategory: BotCategory
    trusted: boolean
  }
} {
  const userAgent = readUserAgent(headers)

  // Only detect known bots, not suspicious patterns
  if (!userAgent) {
    return { isBot: false }
  }

  const userAgentLower = userAgent.toLowerCase()

  const defaultBotTarget = patternMap
    ? undefined
    : matchDefaultBotTarget(userAgentLower)
  if (typeof defaultBotTarget !== 'undefined') {
    const definition = BOT_MAP[defaultBotTarget >> 8]!
    const bot = definition.bots[defaultBotTarget & 255]!
    return {
      isBot: true,
      data: {
        botName: bot.name as BotName,
        botCategory: definition.type,
        trusted: definition.trusted,
      },
    }
  }

  let botData: PatternMapValue | undefined
  if (patternMap) {
    for (const [pattern, candidate] of patternMap) {
      if (userAgentLower.includes(pattern)) {
        botData = candidate
        break
      }
    }
  }
  if (botData) {
    return {
      isBot: true,
      data: {
        botName: botData.botName,
        botCategory: botData.botCategory,
        trusted: botData.trusted,
      },
    }
  }

  return { isBot: false }
}

/**
 * Pure bot detection function using headers
 */
export function getBotDetection(
  headers: Headers | Record<string, string | string[] | undefined>,
  patternMap?: Map<string, PatternMapValue>,
): BotDetectionContext {
  const userAgent = readUserAgent(headers)
  const detection = isBotFromHeaders(headers, patternMap)

  if (detection.isBot && detection.data) {
    return {
      isBot: true,
      userAgent,
      detectionMethod: 'headers',
      botName: detection.data.botName,
      botCategory: detection.data.botCategory,
      trusted: detection.data.trusted,
    }
  }

  return {
    isBot: false,
    userAgent,
  }
}

/**
 * Check if headers indicate a bot
 */
export function isBot(
  headers: Record<string, string | string[] | undefined>,
  patternMap?: Map<string, PatternMapValue>,
): boolean {
  const detection = getBotDetection(headers, patternMap)
  return detection.isBot
}

/**
 * Get bot information if detected
 */
export function getBotInfo(
  headers: Record<string, string | string[] | undefined>,
  patternMap?: Map<string, PatternMapValue>,
) {
  const detection = getBotDetection(headers, patternMap)

  if (!detection.isBot) {
    return null
  }

  return {
    name: detection.botName,
    category: detection.botCategory,
    trusted: detection.trusted,
    method: detection.detectionMethod,
  }
}

/**
 * Convert an object of robots directives (e.g. `{ index: true, 'max-snippet': -1 }`) into
 * a list of robots meta/header directive strings.
 */
export function robotsDirectivesFromObject(obj: Record<string, any>): string[] {
  const directives: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    if (value === false || value === null || value === undefined)
      continue

    // Handle boolean directives
    if (key in ROBOT_DIRECTIVE_VALUES && typeof value === 'boolean' && value) {
      directives.push(ROBOT_DIRECTIVE_VALUES[key as keyof typeof ROBOT_DIRECTIVE_VALUES])
    }
    // Handle max-image-preview
    else if (key === 'max-image-preview' && typeof value === 'string') {
      directives.push(formatMaxImagePreview(value as 'none' | 'standard' | 'large'))
    }
    // Handle max-snippet
    else if (key === 'max-snippet' && typeof value === 'number') {
      directives.push(formatMaxSnippet(value))
    }
    // Handle max-video-preview
    else if (key === 'max-video-preview' && typeof value === 'number') {
      directives.push(formatMaxVideoPreview(value))
    }
    // Handle unavailable_after, a date such as `2027-01-01`
    else if (key === 'unavailable_after' && typeof value === 'string' && value) {
      directives.push(`unavailable_after: ${value}`)
    }
  }
  return directives
}

/**
 * Whether a robots rule (or array of `X-Robots-Tag` header field values) stops a search engine from indexing.
 */
export function isNoIndexRule(rule: string | readonly string[]): boolean {
  return parseRobotsHeaderFields(rule).some(d => d.name === 'noindex' || d.name === 'none')
}

/**
 * Whether a robots rule (or array of `X-Robots-Tag` header field values) stops all search engines from indexing.
 */
export function isUnscopedNoIndexRule(rule: string | readonly string[]): boolean {
  return parseRobotsHeaderFields(rule).some(d => !d.crawler && (d.name === 'noindex' || d.name === 'none'))
}

const SKIP_RAW_HTML_ELEMENTS = new Set([
  'script',
  'style',
  'title',
  'textarea',
  'noscript',
])

const HTML_ASCII_WHITESPACE_RE = /[\t\n\f\r ]/

function isHtmlTagNameBoundary(ch: string | undefined): boolean {
  return ch === undefined || ch === '/' || ch === '>' || HTML_ASCII_WHITESPACE_RE.test(ch)
}

/**
 * Advance past the end of a `<script>` element following HTML5 script data,
 * escaped (`<!--`), and double-escaped (`<!-- ... <script> ... </script> ... -->`) states.
 */
function skipScriptContent(html: string, start: number, allowCdata = false): number {
  const len = html.length
  let i = start
  let escaped = false
  let doubleEscaped = false
  while (i < len) {
    if (allowCdata && html.startsWith('<![CDATA[', i)) {
      const end = html.indexOf(']]>', i + 9)
      if (end === -1)
        return len
      i = end + 3
      continue
    }
    if (!escaped && html.startsWith('<!--', i)) {
      escaped = true
      i += 4
      continue
    }
    if (escaped && html.startsWith('-->', i)) {
      escaped = false
      doubleEscaped = false
      i += 3
      continue
    }
    if (escaped && !doubleEscaped && html.slice(i, i + 7).toLowerCase() === '<script' && isHtmlTagNameBoundary(html[i + 7])) {
      doubleEscaped = true
      i += 7
      continue
    }
    if (html.slice(i, i + 8).toLowerCase() === '</script' && isHtmlTagNameBoundary(html[i + 8])) {
      if (doubleEscaped) {
        doubleEscaped = false
        i += 8
        continue
      }
      const closeGt = html.indexOf('>', i + 8)
      return closeGt === -1
        ? len
        : closeGt + 1
    }
    i++
  }
  return len
}

function skipRawElementContent(html: string, tagName: string, start: number, allowCdata = false): number {
  const len = html.length
  const closeToken = `</${tagName}`
  const tokenLen = closeToken.length
  let i = start
  while (i < len) {
    if (allowCdata && html.startsWith('<![CDATA[', i)) {
      const end = html.indexOf(']]>', i + 9)
      if (end === -1)
        return len
      i = end + 3
      continue
    }
    if (html.slice(i, i + tokenLen).toLowerCase() === closeToken && isHtmlTagNameBoundary(html[i + tokenLen])) {
      const closeGt = html.indexOf('>', i + tokenLen)
      return closeGt === -1
        ? len
        : closeGt + 1
    }
    i++
  }
  return len
}

// Exact case-sensitive WHATWG HTML5 named character references that decode to
// Unicode whitespace or ASCII punctuation (no HTML5 named reference decodes to ASCII letters/digits).
const HTML_NAMED_ENTITIES: Record<string, string> = {
  Tab: '\t',
  NewLine: '\n',
  nbsp: '\u00A0',
  NonBreakingSpace: '\u00A0',
  ensp: '\u2002',
  emsp: '\u2003',
  emsp13: '\u2004',
  emsp14: '\u2005',
  numsp: '\u2007',
  puncsp: '\u2008',
  thinsp: '\u2009',
  ThinSpace: '\u2009',
  hairsp: '\u200A',
  VeryThinSpace: '\u200A',
  MediumSpace: '\u205F',
  ThickSpace: '\u205F\u200A',
  excl: '!',
  quot: '"',
  QUOT: '"',
  num: '#',
  dollar: '$',
  percnt: '%',
  amp: '&',
  AMP: '&',
  apos: '\'',
  lpar: '(',
  rpar: ')',
  ast: '*',
  midast: '*',
  plus: '+',
  comma: ',',
  period: '.',
  sol: '/',
  colon: ':',
  semi: ';',
  lt: '<',
  LT: '<',
  equals: '=',
  gt: '>',
  GT: '>',
  quest: '?',
  commat: '@',
  lsqb: '[',
  lbrack: '[',
  bsol: '\\',
  rsqb: ']',
  rbrack: ']',
  Hat: '^',
  lowbar: '_',
  UnderBar: '_',
  grave: '`',
  DiacriticalGrave: '`',
  lcub: '{',
  lbrace: '{',
  verbar: '|',
  vert: '|',
  VerticalLine: '|',
  rcub: '}',
  rbrace: '}',
}

const HTML_LEGACY_ATTR_ENTITIES = new Set([
  'amp',
  'AMP',
  'lt',
  'LT',
  'gt',
  'GT',
  'quot',
  'QUOT',
  'nbsp',
])

const HTML_ENTITY_RE = /&(?:#x([0-9a-f]+)|#(\d+)|([a-z0-9]+));?/gi

function decodeHtmlEntities(value: string): string {
  if (!value.includes('&'))
    return value
  return value.replace(HTML_ENTITY_RE, (full, hex: string | undefined, dec: string | undefined, named: string | undefined, offset: number, source: string) => {
    if (hex || dec) {
      const cp = hex
        ? Number.parseInt(hex, 16)
        : Number.parseInt(dec!, 10)
      if (!Number.isFinite(cp) || cp === 0 || cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF))
        return '\uFFFD'
      return String.fromCodePoint(cp)
    }
    if (named) {
      if (full.endsWith(';')) {
        if (Object.hasOwn(HTML_NAMED_ENTITIES, named))
          return HTML_NAMED_ENTITIES[named]!
      }
      else if (HTML_LEGACY_ATTR_ENTITIES.has(named)) {
        const next = source[offset + full.length]
        if (!next || !/[=a-z0-9]/i.test(next))
          return HTML_NAMED_ENTITIES[named]!
      }
    }
    return full
  })
}

function parseHtmlAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const len = raw.length
  let i = 0
  while (i < len) {
    while (i < len && (raw[i] === '/' || HTML_ASCII_WHITESPACE_RE.test(raw[i]!)))
      i++
    const nameStart = i
    while (i < len && raw[i] !== '=' && raw[i] !== '/' && raw[i] !== '>' && !HTML_ASCII_WHITESPACE_RE.test(raw[i]!))
      i++
    const name = raw.slice(nameStart, i).toLowerCase()
    if (!name) {
      i++
      continue
    }
    while (i < len && HTML_ASCII_WHITESPACE_RE.test(raw[i]!))
      i++
    let value = ''
    if (raw[i] === '=') {
      i++
      while (i < len && HTML_ASCII_WHITESPACE_RE.test(raw[i]!))
        i++
      const ch = raw[i]
      if (ch === '"' || ch === '\'') {
        i++
        const valStart = i
        while (i < len && raw[i] !== ch)
          i++
        value = decodeHtmlEntities(raw.slice(valStart, i))
        if (i < len)
          i++
      }
      else {
        const valStart = i
        while (i < len && raw[i] !== '>' && !HTML_ASCII_WHITESPACE_RE.test(raw[i]!))
          i++
        value = decodeHtmlEntities(raw.slice(valStart, i))
      }
    }
    if (!(name in attrs))
      attrs[name] = value
  }
  return attrs
}

function findHtmlTagEnd(html: string, start: number): { gt: number, selfClosing: boolean } {
  const len = html.length
  let i = start
  while (i < len) {
    let sawSlash = false
    while (i < len && (html[i] === '/' || HTML_ASCII_WHITESPACE_RE.test(html[i]!))) {
      sawSlash = html[i] === '/'
      i++
    }
    if (i >= len || html[i] === '>')
      return { gt: i, selfClosing: sawSlash }
    while (i < len && html[i] !== '=' && html[i] !== '/' && html[i] !== '>' && !HTML_ASCII_WHITESPACE_RE.test(html[i]!))
      i++
    while (i < len && HTML_ASCII_WHITESPACE_RE.test(html[i]!))
      i++
    if (html[i] === '=') {
      i++
      while (i < len && HTML_ASCII_WHITESPACE_RE.test(html[i]!))
        i++
      const ch = html[i]
      if (ch === '"' || ch === '\'') {
        i++
        while (i < len && html[i] !== ch)
          i++
        if (i < len)
          i++
      }
      else {
        while (i < len && html[i] !== '>' && !HTML_ASCII_WHITESPACE_RE.test(html[i]!))
          i++
      }
    }
  }
  return { gt: len, selfClosing: false }
}

const FOREIGN_HTML_CONTAINERS = new Set(['svg', 'math'])

export function extractRobotsMetaContents(html: string): string[] {
  const results: string[] = []
  const len = html.length
  let i = 0
  let templateDepth = 0
  let foreignDepth = 0
  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt === -1)
      break
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4)
      i = end === -1
        ? len
        : end + 3
      continue
    }
    if (foreignDepth > 0 && html.startsWith('<![CDATA[', lt)) {
      const end = html.indexOf(']]>', lt + 9)
      i = end === -1
        ? len
        : end + 3
      continue
    }
    let pos = lt + 1
    if (pos >= len)
      break
    const isClosing = html[pos] === '/'
    if (isClosing)
      pos++
    const nameStart = pos
    while (pos < len && /[a-z0-9:-]/i.test(html[pos]!))
      pos++
    const tagName = html.slice(nameStart, pos).toLowerCase()
    if (!tagName) {
      i = lt + 1
      continue
    }
    const { gt, selfClosing } = findHtmlTagEnd(html, pos)
    if (gt >= len)
      break
    const nextPos = gt + 1
    if (FOREIGN_HTML_CONTAINERS.has(tagName)) {
      if (isClosing)
        foreignDepth = Math.max(0, foreignDepth - 1)
      else if (!selfClosing)
        foreignDepth++
      i = nextPos
      continue
    }
    // Foreign SVG/MathML elements honor self-closing `/>`; HTML elements never do.
    const isForeignSelfClosing = foreignDepth > 0 && selfClosing
    if (tagName === 'template' && foreignDepth === 0) {
      if (isClosing)
        templateDepth = Math.max(0, templateDepth - 1)
      else
        templateDepth++
      i = nextPos
      continue
    }
    if (!isClosing && !isForeignSelfClosing && tagName === 'script') {
      i = skipScriptContent(html, nextPos, foreignDepth > 0)
      continue
    }
    if (!isClosing && !isForeignSelfClosing && SKIP_RAW_HTML_ELEMENTS.has(tagName)) {
      i = skipRawElementContent(html, tagName, nextPos, foreignDepth > 0)
      continue
    }
    if (!isClosing && templateDepth === 0 && foreignDepth === 0 && tagName === 'meta') {
      const attrs = parseHtmlAttributes(html.slice(pos, gt))
      if (attrs.name?.trim().toLowerCase() === 'robots' && attrs.content) {
        const content = attrs.content.trim()
        if (content)
          results.push(content)
      }
    }
    i = nextPos
  }
  return results
}

const PARAMETERIZED_ROBOTS_DIRECTIVES = new Set([
  'max-snippet',
  'max-image-preview',
  'max-video-preview',
  'unavailable_after',
])

const RFC_WEEKDAY_RE = /^(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)$/i
const RFC_DATE_CONTINUATION_RE = /^\s*\d{1,2}[\s-]+[a-z]{3}[\s-]+\d{2,4}\b/i
const VALID_ROBOTS_TOKEN_RE = /^[\w-]+$/

interface ParsedRobotsDirective {
  body: string
  crawler: string
  crawlerRaw: string
  name: string
  key: string
}

function normalizeRobotsDirective(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
}

/**
 * Normalize a robots directive string into a valid ASCII HTTP header field value.
 */
export function normalizeRobotsHeaderValue(value: string): string {
  return normalizeRobotsDirective(value)
}

function splitRobotsDirectiveTokens(rule: string): string[] {
  const parts = rule.split(',')
  const tokens: string[] = []
  for (let i = 0; i < parts.length; i++) {
    let token = parts[i]!
    // RFC 822/1123/850 dates in `unavailable_after` include a comma after the weekday.
    const match = token.match(/(?:^|:)\s*unavailable_after\s*:\s*([a-z]+)\s*$/i)
    if (match && RFC_WEEKDAY_RE.test(match[1]!) && i + 1 < parts.length && RFC_DATE_CONTINUATION_RE.test(parts[i + 1]!))
      token = `${token},${parts[++i]!}`
    tokens.push(token)
  }
  return tokens
}

function parseScopedRobotsDirectives(rule: string): ParsedRobotsDirective[] {
  const directives: ParsedRobotsDirective[] = []
  let activeCrawler = ''
  let activeCrawlerRaw = ''
  for (const part of splitRobotsDirectiveTokens(rule)) {
    // Keep non-ASCII characters intact so invalid tokens like `no\u200Bindex` do not match `noindex`.
    const trimmed = part.trim()
    if (!trimmed)
      continue
    const colon = trimmed.indexOf(':')
    if (colon !== -1) {
      const leftRaw = trimmed.slice(0, colon).trim()
      const left = leftRaw.toLowerCase()
      if (PARAMETERIZED_ROBOTS_DIRECTIVES.has(left)) {
        const key = activeCrawler
          ? `${activeCrawler}:${left}`
          : left
        directives.push({
          body: trimmed,
          crawler: activeCrawler,
          crawlerRaw: activeCrawlerRaw,
          name: left,
          key,
        })
        continue
      }
      if (VALID_ROBOTS_TOKEN_RE.test(leftRaw)) {
        activeCrawler = left
        activeCrawlerRaw = leftRaw
        const right = trimmed.slice(colon + 1).trim()
        if (!right)
          continue
        const rightColon = right.indexOf(':')
        const name = (rightColon === -1
          ? right
          : right.slice(0, rightColon)).trim().toLowerCase()
        directives.push({
          body: right,
          crawler: activeCrawler,
          crawlerRaw: activeCrawlerRaw,
          name,
          key: `${activeCrawler}:${name}`,
        })
        continue
      }
    }
    const name = trimmed.toLowerCase()
    const key = activeCrawler
      ? `${activeCrawler}:${name}`
      : name
    directives.push({
      body: trimmed,
      crawler: activeCrawler,
      crawlerRaw: activeCrawlerRaw,
      name,
      key,
    })
  }
  return directives
}

function formatSerializedDirectives(directives: ParsedRobotsDirective[]): string {
  const output: string[] = []
  let emittedCrawler = ''
  for (const directive of directives) {
    if (!VALID_ROBOTS_TOKEN_RE.test(directive.name))
      continue
    const body = normalizeRobotsDirective(directive.body)
    if (!body)
      continue
    if (directive.crawler !== emittedCrawler) {
      emittedCrawler = directive.crawler
      output.push(directive.crawler
        ? `${directive.crawlerRaw}: ${body}`
        : body)
    }
    else {
      output.push(body)
    }
  }
  return output.join(', ')
}

const IMAGE_PREVIEW_STRICTNESS: Record<string, number> = {
  none: 0,
  standard: 1,
  large: 2,
}

function parseRobotsHeaderFields(rule: string | readonly string[]): ParsedRobotsDirective[] {
  if (typeof rule === 'string')
    return parseScopedRobotsDirectives(rule)
  const directives: ParsedRobotsDirective[] = []
  for (const field of rule)
    directives.push(...parseScopedRobotsDirectives(field))
  return directives
}

const STRICT_INTEGER_RE = /^-?\d+$/
const BASIC_ISO_8601_RE = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})?)?$/i

function parseRobotsDate(value: string): number {
  const basic = value.match(BASIC_ISO_8601_RE)
  if (basic) {
    const [, year, month, day, hour, minute, second, ms, tz] = basic
    const datePart = `${year}-${month}-${day}`
    if (!hour)
      return Date.parse(datePart)
    const tzPart = tz && /^[+-]\d{4}$/.test(tz)
      ? `${tz.slice(0, 3)}:${tz.slice(3)}`
      : (tz || '')
    const msPart = ms
      ? `.${ms}`
      : ''
    return Date.parse(`${datePart}T${hour}:${minute}:${second}${msPart}${tzPart}`)
  }
  return Date.parse(value)
}

function directiveParameterValue(body: string): string | undefined {
  const colon = body.indexOf(':')
  return colon === -1
    ? undefined
    : body.slice(colon + 1).trim()
}

function isValidParameterizedDirective(directive: ParsedRobotsDirective): boolean {
  if (!PARAMETERIZED_ROBOTS_DIRECTIVES.has(directive.name))
    return true
  const val = directiveParameterValue(directive.body)
  if (!val)
    return false
  if (directive.name === 'max-snippet' || directive.name === 'max-video-preview') {
    if (!STRICT_INTEGER_RE.test(val))
      return false
    const num = Number(val)
    return Number.isSafeInteger(num) && num >= -1
  }
  if (directive.name === 'max-image-preview')
    return Object.hasOwn(IMAGE_PREVIEW_STRICTNESS, val.toLowerCase())
  if (directive.name === 'unavailable_after')
    return !Number.isNaN(parseRobotsDate(val))
  return true
}

function isStricterParameterizedDirective(incoming: ParsedRobotsDirective, existing: ParsedRobotsDirective): boolean {
  const incomingVal = directiveParameterValue(incoming.body)
  const existingVal = directiveParameterValue(existing.body)
  if (incomingVal === undefined || existingVal === undefined)
    return false
  if (incoming.name === 'max-snippet' || incoming.name === 'max-video-preview') {
    const incomingNum = Number(incomingVal)
    const existingNum = Number(existingVal)
    if (!Number.isFinite(incomingNum) || !Number.isFinite(existingNum))
      return false
    const incomingRank = incomingNum < 0
      ? Number.POSITIVE_INFINITY
      : incomingNum
    const existingRank = existingNum < 0
      ? Number.POSITIVE_INFINITY
      : existingNum
    return incomingRank < existingRank
  }
  if (incoming.name === 'max-image-preview') {
    const incomingRank = IMAGE_PREVIEW_STRICTNESS[incomingVal.toLowerCase()]
    const existingRank = IMAGE_PREVIEW_STRICTNESS[existingVal.toLowerCase()]
    return incomingRank !== undefined && existingRank !== undefined && incomingRank < existingRank
  }
  if (incoming.name === 'unavailable_after') {
    const incomingTime = parseRobotsDate(incomingVal)
    const existingTime = parseRobotsDate(existingVal)
    return !Number.isNaN(incomingTime) && !Number.isNaN(existingTime) && incomingTime < existingTime
  }
  return false
}

function combineMetaDirectives(metaContents: readonly string[]): ParsedRobotsDirective[] {
  const allMeta = parseRobotsHeaderFields(metaContents)
  const unscopedNames = new Set(allMeta.filter(d => !d.crawler).map(d => d.name))
  const dropUnscopedNames = new Set<string>()
  if (unscopedNames.has('none') || unscopedNames.has('noindex')) {
    dropUnscopedNames.add('index')
    dropUnscopedNames.add('all')
  }
  if (unscopedNames.has('none') || unscopedNames.has('nofollow'))
    dropUnscopedNames.add('follow')

  const combined: ParsedRobotsDirective[] = []
  const indexByKey = new Map<string, number>()
  for (const directive of allMeta) {
    if (!VALID_ROBOTS_TOKEN_RE.test(directive.name) || !isValidParameterizedDirective(directive))
      continue
    if (!directive.crawler) {
      if (dropUnscopedNames.has(directive.name))
        continue
      if (unscopedNames.has('none') && (directive.name === 'noindex' || directive.name === 'nofollow'))
        continue
    }
    const existingIndex = indexByKey.get(directive.key)
    if (existingIndex !== undefined) {
      if (isStricterParameterizedDirective(directive, combined[existingIndex]!))
        combined[existingIndex] = directive
      continue
    }
    indexByKey.set(directive.key, combined.length)
    combined.push(directive)
  }
  // Place unscoped indexing directives (`noindex` / `none`) first for canonical header formatting.
  combined.sort((a, b) => {
    const aPrimary = !a.crawler && (a.name === 'noindex' || a.name === 'none')
      ? 0
      : 1
    const bPrimary = !b.crawler && (b.name === 'noindex' || b.name === 'none')
      ? 0
      : 1
    return aPrimary - bPrimary
  })
  return combined
}

function mergeNoIndexDirectives(headerRule: string | readonly string[], metaDirectives: readonly ParsedRobotsDirective[]): string {
  const headerDirectives = parseRobotsHeaderFields(headerRule)
  const unscopedNames = new Set([
    ...metaDirectives.filter(d => !d.crawler).map(d => d.name),
    ...headerDirectives.filter(d => !d.crawler).map(d => d.name),
  ])
  const dropUnscopedNames = new Set(['index', 'all'])
  if (unscopedNames.has('none') || unscopedNames.has('nofollow'))
    dropUnscopedNames.add('follow')

  const unscoped: ParsedRobotsDirective[] = []
  const scoped: ParsedRobotsDirective[] = []
  const indexByKey = new Map<string, { list: ParsedRobotsDirective[], index: number }>()
  const pushDirective = (directive: ParsedRobotsDirective) => {
    if (!VALID_ROBOTS_TOKEN_RE.test(directive.name) || !isValidParameterizedDirective(directive))
      return
    if (!directive.crawler) {
      if (dropUnscopedNames.has(directive.name))
        return
      if (unscopedNames.has('none') && (directive.name === 'noindex' || directive.name === 'nofollow'))
        return
    }
    const existing = indexByKey.get(directive.key)
    if (existing) {
      if (isStricterParameterizedDirective(directive, existing.list[existing.index]!))
        existing.list[existing.index] = directive
      return
    }
    const list = directive.crawler
      ? scoped
      : unscoped
    indexByKey.set(directive.key, { list, index: list.length })
    list.push(directive)
  }

  for (const directive of metaDirectives)
    pushDirective(directive)

  for (const directive of headerDirectives)
    pushDirective(directive)

  return formatSerializedDirectives([
    ...unscoped,
    ...scoped,
  ])
}

function isPermissiveDefaultDirective(directive: ParsedRobotsDirective): boolean {
  if (directive.crawler)
    return false
  if (directive.name === 'index' || directive.name === 'all' || directive.name === 'follow')
    return true
  const val = directiveParameterValue(directive.body)?.toLowerCase()
  if (directive.name === 'max-snippet' || directive.name === 'max-video-preview')
    return val === '-1'
  if (directive.name === 'max-image-preview')
    return val === 'large'
  return false
}

/**
 * Preserve explicit restrictions from a configured route rule when a page sets an unscoped `noindex` header.
 * Permissive defaults (`index`, `follow`, `max-snippet:-1`, `max-video-preview:-1`, `max-image-preview:large`)
 * are not carried over so an explicit `X-Robots-Tag: noindex` stays concise.
 */
export function mergeRobotsHeaderWithConfiguredRestrictions(
  observedHeaders: string | readonly string[],
  configuredRule: string,
): string | undefined {
  const restrictions = parseRobotsHeaderFields(configuredRule)
    .filter(d => VALID_ROBOTS_TOKEN_RE.test(d.name) && isValidParameterizedDirective(d) && !isPermissiveDefaultDirective(d))
  if (!restrictions.length)
    return undefined
  const observedDirectives = parseRobotsHeaderFields(observedHeaders)
  const merged = mergeNoIndexDirectives(formatSerializedDirectives(restrictions), observedDirectives)
  const normalizedObserved = formatSerializedDirectives(observedDirectives)
  return merged && merged !== normalizedObserved
    ? merged
    : undefined
}

function isExplicitIndexRule(rule: string): boolean {
  return parseScopedRobotsDirectives(rule).some(d => !d.crawler && (d.name === 'index' || d.name === 'all'))
}

export type RobotsHeaderMetaReconciliation
  = | { _tag: 'Aligned' }
    | { _tag: 'TightenHeader', headerRule: string, metaRule: string, nextHeaderRule: string }
    | { _tag: 'KeepNoIndexHeader', headerRule: string, metaRule: string }

/**
 * Compare an `X-Robots-Tag` header rule (or array of header field values) against `<meta name="robots">`
 * directives (either parsed from rendered HTML or supplied directly from resolved head tags).
 * The stricter `noindex` or `none` directive always wins while preserving orthogonal header directives.
 */
export function reconcileRobotsHeaderWithMeta(
  headerRule: string | readonly string[],
  htmlOrMetaContents: string | readonly string[],
): RobotsHeaderMetaReconciliation {
  const metaContents = typeof htmlOrMetaContents === 'string'
    ? extractRobotsMetaContents(htmlOrMetaContents)
    : htmlOrMetaContents.map(content => content.trim()).filter(Boolean)
  if (!metaContents.length)
    return { _tag: 'Aligned' }

  const headerRuleDisplay = typeof headerRule === 'string'
    ? headerRule
    : headerRule.join(', ')
  const headerIsNoIndex = isUnscopedNoIndexRule(headerRule)
  const hasNoIndexMeta = metaContents.some(isUnscopedNoIndexRule)
  if (!headerIsNoIndex && hasNoIndexMeta) {
    const combinedMeta = combineMetaDirectives(metaContents)
    return {
      _tag: 'TightenHeader',
      headerRule: headerRuleDisplay,
      metaRule: formatSerializedDirectives(combinedMeta),
      nextHeaderRule: mergeNoIndexDirectives(headerRule, combinedMeta),
    }
  }
  if (headerIsNoIndex && !hasNoIndexMeta) {
    const indexMeta = metaContents.find(isExplicitIndexRule)
    if (indexMeta) {
      return {
        _tag: 'KeepNoIndexHeader',
        headerRule: headerRuleDisplay,
        metaRule: formatSerializedDirectives(parseScopedRobotsDirectives(indexMeta)),
      }
    }
  }
  return { _tag: 'Aligned' }
}

export function normaliseRobotsRouteRule(config: RobotsRouteRuleConfig | undefined | null) {
  if (!config)
    return undefined
  // parse allow
  let allow: boolean | undefined
  if (typeof config.robots === 'boolean')
    allow = config.robots
  else if (typeof config.robots === 'object' && config.robots !== null && 'indexable' in config.robots && typeof config.robots.indexable !== 'undefined')
    allow = config.robots.indexable
  // parse rule
  let rule: string | undefined
  if (typeof config.robots === 'object' && config.robots !== null) {
    // Check if it has a rule property (old format)
    if ('rule' in config.robots && typeof config.robots.rule !== 'undefined') {
      rule = config.robots.rule
    }
    // Check if it's using the new directive format
    else if (!('indexable' in config.robots)) {
      const directives = robotsDirectivesFromObject(config.robots)
      if (directives.length > 0) {
        rule = directives.join(', ')
      }
    }
  }
  else if (typeof config.robots === 'string') {
    rule = config.robots
  }
  if (rule && typeof allow === 'undefined') {
    // Check if any of the directives indicate disallow
    const disallowIndicators = ['none', 'noindex']
    allow = !disallowIndicators.some(indicator =>
      rule === indicator || rule.split(',').some(part => part.trim() === indicator),
    )
  }
  if (typeof allow === 'undefined' && typeof rule === 'undefined')
    return
  return {
    allow,
    rule,
  }
}
