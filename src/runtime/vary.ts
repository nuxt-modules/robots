import type { RobotsGroupResolved } from './types'
import { matchRobotsTxtRule } from '@nuxtjs/robots/util'

// a version or a `*` after a group's token, as in `Googlebot/2.1` and `Googlebot*`
const GROUP_TOKEN_SUFFIX_RE = /(?:\/[\d.]*|\*)$/

/**
 * Whether robots.txt decides the path differently for one crawler than for the `*` groups.
 * A cached response for such a path must vary by `User-Agent`.
 *
 * Each named group is checked on its own, with only the `*` groups beside it. A crawler that
 * several groups name gets the verdict of one of them, so this never misses a variation.
 */
export function robotsTxtVariesByUserAgent(groups: RobotsGroupResolved[], path: string, options?: { skipRootDisallow?: boolean }): boolean {
  const wildcard = groups.filter(group => group.userAgent.includes('*'))
  const named = groups.filter(group => group.userAgent.some(userAgent => userAgent !== '*'))
  if (!named.length)
    return false
  const allows = (candidates: RobotsGroupResolved[], userAgent?: string) => matchRobotsTxtRule(candidates, path, userAgent, options)?.allow !== false
  const wildcardAllows = allows(groups)
  return named.some(group => group.userAgent
    .map(userAgent => userAgent.trim().replace(GROUP_TOKEN_SUFFIX_RE, ''))
    .some(userAgent => userAgent && allows([group, ...wildcard], userAgent) !== wildcardAllows))
}

/** The `Vary` header value with `User-Agent` added once. */
export function withUserAgentVary(vary: string | number | string[] | null | undefined): string {
  const names = [vary ?? []].flat().join(',').split(',').map(name => name.trim()).filter(Boolean)
  if (names.some(name => name === '*' || name.toLowerCase() === 'user-agent'))
    return names.join(', ')
  return [...names, 'User-Agent'].join(', ')
}
