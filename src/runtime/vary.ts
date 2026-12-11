import type { RobotsGroupResolved } from './types'
import { matchRobotsTxtRule } from '@nuxtjs/robots/util'

// a version or a `*` after a group's token, as in `Googlebot/2.1` and `Googlebot*`
const GROUP_TOKEN_SUFFIX_RE = /(?:\/[\d.]*|\*)$/
// a group value that is one product token, which the matcher compares with the User-Agent tokens
const PRODUCT_TOKEN_RE = /^[\w-]+$/

/**
 * Whether robots.txt decides the path differently for one crawler than for the `*` groups.
 * A cached response for such a path must vary by `User-Agent`.
 *
 * Each group value is tried as a User-Agent header against all groups, as the page rule does.
 * A phrase value, such as `Bot/preview`, is tried as written and inside a comment, where it carries no product token.
 */
export function robotsTxtVariesByUserAgent(groups: RobotsGroupResolved[], path: string, options?: { skipRootDisallow?: boolean }): boolean {
  const allows = (userAgent?: string) => matchRobotsTxtRule(groups, path, userAgent, options)?.allow !== false
  const probes = new Set(groups.flatMap(group => group.userAgent)
    .map(userAgent => userAgent.trim().replace(GROUP_TOKEN_SUFFIX_RE, ''))
    .filter(Boolean)
    // a phrase can also start a product, such as `Bot/preview`, which names a `Bot` group too
    .flatMap(value => PRODUCT_TOKEN_RE.test(value)
      ? [value]
      : [value, `(+${value})`]))
  if (!probes.size)
    return false
  const wildcardAllows = allows()
  for (const probe of probes) {
    if (allows(probe) !== wildcardAllows)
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
