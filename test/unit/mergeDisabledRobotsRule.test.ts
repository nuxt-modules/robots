import { describe, expect, it } from 'vitest'
import { isPermanentErrorStatus, isUnscopedNoIndexRule, mergeDisabledRobotsRule } from '../../src/util'

describe('isPermanentErrorStatus', () => {
  it.each([
    [404, true],
    [410, true],
    [451, true],
    [200, false],
    [400, false],
    [401, false],
    [403, false],
    [429, false],
    [500, false],
    [502, false],
    [503, false],
    [504, false],
  ])('classifies HTTP %i as permanent=%s', (status, expected) => {
    expect(isPermanentErrorStatus(status)).toBe(expected)
  })
})

describe('mergeDisabledRobotsRule', () => {
  it.each([
    ['noindex, nofollow', undefined, 'noindex, nofollow'],
    ['noindex, nofollow', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1', 'noindex, nofollow'],
    ['noindex, nofollow', 'noindex, noai', 'noindex, nofollow, noai'],
    ['noindex, nofollow', 'index, noai, noarchive', 'noindex, nofollow, noai, noarchive'],
    ['none', 'noindex, nofollow, noai', 'none, noai'],
    ['noindex, nofollow', 'index, unavailable_after: Mon, 25 Jun 2031 15:00:00 GMT', 'noindex, nofollow, unavailable_after: Mon, 25 Jun 2031 15:00:00 GMT'],
    ['noindex, nofollow', 'googlebot: index', 'noindex, nofollow'],
    ['noindex, nofollow', 'googlebot: index, noarchive', 'noindex, nofollow, googlebot: noarchive'],
    ['noindex, nofollow', 'googlebot: follow, max-snippet:-1', 'noindex, nofollow'],
    [
      'noindex, nofollow',
      ['index, noai', 'max-snippet:0'],
      'noindex, nofollow, noai, max-snippet:0',
    ],
    [
      'noindex, nofollow',
      ['googlebot: nosnippet', 'noimageindex'],
      'noindex, nofollow, noimageindex, googlebot: nosnippet',
    ],
  ])('merges %j with %j into %j', (disabledValue, existingRule, expected) => {
    expect(mergeDisabledRobotsRule(disabledValue, existingRule)).toBe(expected)
  })

  it('detects unscoped noindex across string and header array inputs', () => {
    expect(isUnscopedNoIndexRule(['index, follow', 'noindex'])).toBe(true)
    expect(isUnscopedNoIndexRule(['index, follow'])).toBe(false)
    expect(isUnscopedNoIndexRule('googlebot: noindex')).toBe(false)
  })
})
