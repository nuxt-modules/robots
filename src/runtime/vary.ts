import type { RobotsGroupResolved } from './types'
import { matchRobotsTxtRule } from '@nuxtjs/robots/util'

// a version or a `*` after a group's token, as in `Googlebot/2.1` and `Googlebot*`
const GROUP_TOKEN_SUFFIX_RE = /(?:\/[\d.]*|\*)$/

/**
 * Whether robots.txt decides the path differently for one crawler than for the `*` groups.
 * A cached response for such a path must vary by `User-Agent`.
 */
export function robotsTxtVariesByUserAgent(groups: RobotsGroupResolved[], path: string, options?: { skipRootDisallow?: boolean }): boolean {
  const allows = (userAgent?: string) => matchRobotsTxtRule(groups, path, userAgent, options)?.allow !== false
  const agents = new Set(groups.flatMap(group => group.userAgent)
    .map(userAgent => userAgent.trim().replace(GROUP_TOKEN_SUFFIX_RE, ''))
    .filter(userAgent => userAgent && userAgent !== '*'))
  if (!agents.size)
    return false
  const wildcard = allows()
  for (const agent of agents) {
    if (allows(agent) !== wildcard)
      return true
  }
  return false
}

/** The `Vary` header value with `User-Agent` added once. */
export function withUserAgentVary(vary: string | number | string[] | null | undefined): string {
  const names = [vary ?? []].flat().join(',').split(',').map(name => name.trim()).filter(Boolean)
  if (names.some(name => name === '*' || name.toLowerCase() === 'user-agent'))
    return names.join(', ')
  return [...names, 'User-Agent'].join(', ')
}
