import { describe, expect, it } from 'vitest'
import { isUnscopedNoIndexRule, mergeRobotsHeaderWithConfiguredRestrictions, normalizeRobotsHeaderValue, reconcileRobotsHeaderWithMeta } from '../../src/util'

const ENABLED_RULE = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
const DISABLED_RULE = 'noindex, nofollow'

describe('isUnscopedNoIndexRule', () => {
  it.each([
    ['noindex', true],
    ['noindex, nofollow', true],
    ['none', true],
    ['NOINDEX', true],
    ['NoIndex, Follow', true],
    ['NONE', true],
    ['index, follow', false],
    ['noai, noimageai', false],
    ['', false],
    ['unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noindex', true],
    ['unavailable_after: Wednesday, 25-Jun-31 15:00:00 GMT, none', true],
    ['unavailable_after: Wed, noindex', true],
    ['googlebot: unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noindex', false],
    ['googlebot: nofollow, noindex', false],
    ['no\u200Bindex', false],
    ['noindex\u200B', false],
  ])('classifies %j as %s', (rule, expected) => {
    expect(isUnscopedNoIndexRule(rule)).toBe(expected)
  })
})

describe('reconcileRobotsHeaderWithMeta', () => {
  it.each([
    [
      ENABLED_RULE,
      ['noindex'],
      'noindex',
      ['noindex'],
    ],
    [
      ENABLED_RULE,
      ['noindex, follow'],
      'noindex, follow',
      ['noindex, follow'],
    ],
    [
      ENABLED_RULE,
      ['noindex, nofollow'],
      'noindex, nofollow',
      ['noindex, nofollow'],
    ],
    [
      ENABLED_RULE,
      ['none'],
      'none',
      ['none'],
    ],
    [
      'index, nofollow, noimageindex',
      ['noindex'],
      'noindex',
      ['noindex, nofollow, noimageindex'],
    ],
    [
      'index, nofollow, noimageindex',
      ['none'],
      'none',
      ['none, noimageindex'],
    ],
    [
      'index, follow, max-snippet:-1',
      ['noindex, max-snippet:0'],
      'noindex, max-snippet:0',
      ['noindex, max-snippet:0'],
    ],
    [
      'index, follow',
      ['NOINDEX, FOLLOW'],
      'NOINDEX, FOLLOW',
      ['NOINDEX, FOLLOW'],
    ],
    [
      'index, follow',
      ['index, follow', 'noindex'],
      'noindex, follow',
      ['noindex, follow'],
    ],
    [
      'index, follow',
      ['noindex,\u202Fnofollow'],
      'noindex, nofollow',
      ['noindex, nofollow'],
    ],
    [
      'googlebot: nofollow, googlebot: noimageindex',
      ['noindex'],
      'noindex',
      ['noindex', 'googlebot: nofollow, noimageindex'],
    ],
    [
      'otherbot: nofollow, noimageindex, googlebot: nofollow, noimageindex',
      ['noindex'],
      'noindex',
      ['noindex', 'otherbot: nofollow, noimageindex', 'googlebot: nofollow, noimageindex'],
    ],
    [
      'googlebot: nofollow, otherbot: noimageindex, googlebot: nofollow, max-snippet:0',
      ['noindex'],
      'noindex',
      ['noindex', 'googlebot: nofollow, max-snippet:0', 'otherbot: noimageindex'],
    ],
    [
      'googlebot: unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noimageindex',
      ['noindex'],
      'noindex',
      ['noindex', 'googlebot: unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noimageindex'],
    ],
    [
      'index, follow',
      ['noindex, no\u200Bfollow'],
      'noindex',
      ['noindex'],
    ],
    [
      ['googlebot: nofollow', 'noimageindex'],
      ['noindex'],
      'noindex',
      ['noindex, noimageindex', 'googlebot: nofollow'],
    ],
    [
      'index, max-snippet:0, max-image-preview:standard, max-video-preview:5',
      ['noindex, max-snippet:-1, max-image-preview:large, max-video-preview:-1'],
      'noindex, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
      ['noindex, max-snippet:0, max-image-preview:standard, max-video-preview:5'],
    ],
    [
      'index, max-snippet:0, max-image-preview:standard, max-video-preview:5',
      ['noindex, max-snippet:bogus, max-image-preview:bogus, max-video-preview:bogus'],
      'noindex',
      ['noindex, max-snippet:0, max-image-preview:standard, max-video-preview:5'],
    ],
    [
      'index, unavailable_after: 2031-06-25',
      ['noindex, unavailable_after: bogus'],
      'noindex',
      ['noindex, unavailable_after: 2031-06-25'],
    ],
    [
      'index, unavailable_after: 20310625T150000Z',
      ['noindex'],
      'noindex',
      ['noindex, unavailable_after: 20310625T150000Z'],
    ],
    [
      'index, unavailable_after: 20310625T150000Z',
      ['noindex, unavailable_after: 20310625T120000Z'],
      'noindex, unavailable_after: 20310625T120000Z',
      ['noindex, unavailable_after: 20310625T120000Z'],
    ],
    [
      'googlebot: nofollow, noindex',
      ['noindex'],
      'noindex',
      ['noindex', 'googlebot: nofollow, noindex'],
    ],
    [
      'index, follow',
      ['noindex', 'none'],
      'none',
      ['none'],
    ],
    [
      ['index, noarchive', 'index, nofollow'],
      ['noindex'],
      'noindex',
      ['noindex, noarchive, nofollow'],
    ],
    [
      ['index, follow', 'index, nofollow'],
      ['noindex'],
      'noindex',
      ['noindex, nofollow'],
    ],
    [
      'index, unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT',
      ['noindex'],
      'noindex',
      ['noindex, unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT'],
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex">',
      'noindex',
      ['noindex'],
    ],
    [
      'index, follow',
      '<meta content=\'noindex\' name=\'robots\'>',
      'noindex',
      ['noindex'],
    ],
  ])('tightens %j with %j', (headerRule, metaInput, expectedMetaRule, expectedHeaderValues) => {
    const result = reconcileRobotsHeaderWithMeta(headerRule, metaInput)
    expect(result).toEqual({
      _tag: 'TightenHeader',
      headerRule: Array.isArray(headerRule)
        ? headerRule.join(', ')
        : headerRule,
      metaRule: expectedMetaRule,
      nextHeaderRule: expectedHeaderValues.join(', '),
      nextHeaderValues: expectedHeaderValues,
    })
    if (result._tag === 'TightenHeader') {
      const headers = new Headers()
      for (const value of result.nextHeaderValues)
        headers.append('X-Robots-Tag', value)
      expect(headers.get('x-robots-tag')).toBe(expectedHeaderValues.join(', '))
    }
  })

  it.each([
    [
      DISABLED_RULE,
      ['index, follow'],
      'index, follow',
    ],
    [
      'noindex',
      ['index'],
      'index',
    ],
    [
      'none',
      ['all'],
      'all',
    ],
    [
      DISABLED_RULE,
      ['INDEX, FOLLOW'],
      'INDEX, FOLLOW',
    ],
    [DISABLED_RULE, '<meta name="robots" content="index, follow">', 'index, follow'],
  ])('keeps non-indexable header %j when meta has %j', (headerRule, metaInput, expectedMetaRule) => {
    expect(reconcileRobotsHeaderWithMeta(headerRule, metaInput)).toEqual({
      _tag: 'KeepNoIndexHeader',
      headerRule,
      metaRule: expectedMetaRule,
    })
  })

  it.each([
    [
      ENABLED_RULE,
      ['index, follow'],
    ],
    [
      ENABLED_RULE,
      ['no\u200Bindex'],
    ],
    [ENABLED_RULE, []],
    [ENABLED_RULE, '<meta name="googlebot" content="noindex">'],
    [ENABLED_RULE, '<meta name="description" content="noindex">'],
    [ENABLED_RULE, '<!-- <meta name="robots" content="noindex"> -->'],
    [ENABLED_RULE, '<script>const tag = \'<meta name="robots" content="noindex">\'</script>'],
    [ENABLED_RULE, '<style>/* <meta name="robots" content="noindex"> */</style>'],
    [ENABLED_RULE, '<template><meta name="robots" content="noindex"></template>'],
    [ENABLED_RULE, ''],
    [
      DISABLED_RULE,
      ['noindex, nofollow'],
    ],
    [
      DISABLED_RULE,
      ['noindex'],
    ],
    [
      DISABLED_RULE,
      ['noai'],
    ],
    [
      DISABLED_RULE,
      ['index', 'noindex'],
    ],
  ])('treats header %j and meta %j as aligned', (headerRule, metaInput) => {
    expect(reconcileRobotsHeaderWithMeta(headerRule, metaInput)).toEqual({
      _tag: 'Aligned',
    })
  })

  it('normalizes Unicode whitespace for HTTP header safety', () => {
    expect(normalizeRobotsHeaderValue('noindex,\u202Fnofollow')).toBe('noindex, nofollow')
  })

  it('preserves explicit route restrictions when a page sets an unscoped noindex header', () => {
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex, noarchive', 'index, nofollow')).toEqual(['noindex, noarchive, nofollow'])
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex, follow', 'index, nofollow')).toEqual(['noindex, nofollow'])
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex, max-snippet:50', 'index, max-snippet:0')).toEqual(['noindex, max-snippet:0'])
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex', 'googlebot: noarchive')).toEqual(['noindex', 'googlebot: noarchive'])
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex', ENABLED_RULE)).toBeUndefined()
    expect(mergeRobotsHeaderWithConfiguredRestrictions('none', 'index, nofollow')).toBeUndefined()
  })
})
