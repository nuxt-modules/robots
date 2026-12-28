import { describe, expect, it } from 'vitest'
import { mergeDisabledRobotsRule } from '../../src/util'

describe('mergeDisabledRobotsRule', () => {
  it.each([
    ['noindex, nofollow', undefined, 'noindex, nofollow'],
    ['noindex, nofollow', 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1', 'noindex, nofollow'],
    ['noindex, nofollow', 'noindex, noai', 'noindex, nofollow, noai'],
    ['noindex, nofollow', 'index, noai, noarchive', 'noindex, nofollow, noai, noarchive'],
    ['none', 'noindex, nofollow, noai', 'none, noai'],
    [
      'noindex, nofollow',
      ['index, noai', 'max-snippet:0'],
      'noindex, nofollow, noai, max-snippet:0',
    ],
  ])('merges %j with %j into %j', (disabledValue, existingRule, expected) => {
    expect(mergeDisabledRobotsRule(disabledValue, existingRule)).toBe(expected)
  })
})
