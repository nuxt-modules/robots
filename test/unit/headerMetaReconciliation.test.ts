import { describe, expect, it } from 'vitest'
import { isNoIndexRule, mergeRobotsHeaderWithConfiguredRestrictions, normalizeRobotsHeaderValue, reconcileRobotsHeaderWithMeta } from '../../src/util'

const ENABLED_RULE = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
const DISABLED_RULE = 'noindex, nofollow'

describe('isNoIndexRule', () => {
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
    ['googlebot: unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noindex', true],
    ['googlebot: nofollow, noindex', true],
    ['no\u200Bindex', false],
    ['noindex\u200B', false],
  ])('classifies %j as %s', (rule, expected) => {
    expect(isNoIndexRule(rule)).toBe(expected)
  })
})

describe('reconcileRobotsHeaderWithMeta', () => {
  it.each([
    [
      ENABLED_RULE,
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ],
    [
      ENABLED_RULE,
      '<meta name="robots" content="noindex, nofollow">',
      'noindex, nofollow',
      'noindex, nofollow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ],
    [
      'index, follow',
      '<meta name="robots" content="none">',
      'none',
      'none',
    ],
    [
      'index, nofollow, noimageindex',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, nofollow, noimageindex',
    ],
    [
      'index, nofollow, noimageindex',
      '<meta name="robots" content="none">',
      'none',
      'none, noimageindex',
    ],
    [
      'index, follow, max-snippet:-1',
      '<meta name="robots" content="noindex, max-snippet:0">',
      'noindex, max-snippet:0',
      'noindex, max-snippet:0, follow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="NOINDEX, FOLLOW">',
      'NOINDEX, FOLLOW',
      'NOINDEX, FOLLOW',
    ],
    [
      'index, follow',
      '<meta content=\'noindex\' name=\'robots\'>',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="index, follow"><meta name="robots" content="noindex">',
      'noindex, follow',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex,\u202Fnofollow">',
      'noindex, nofollow',
      'noindex, nofollow',
    ],
    [
      'googlebot: nofollow, googlebot: noimageindex',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, googlebot: nofollow, noimageindex',
    ],
    [
      'otherbot: nofollow, noimageindex, googlebot: nofollow, noimageindex',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, otherbot: nofollow, noimageindex, googlebot: nofollow, noimageindex',
    ],
    [
      'googlebot: nofollow, otherbot: noimageindex, googlebot: nofollow, max-snippet:0',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, googlebot: nofollow, otherbot: noimageindex, googlebot: max-snippet:0',
    ],
    [
      'googlebot: unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noimageindex',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, googlebot: unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT, noimageindex',
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex, no\u200Bfollow">',
      'noindex',
      'noindex, follow',
    ],
    [
      ['googlebot: nofollow', 'noimageindex'],
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, noimageindex, googlebot: nofollow',
    ],
    [
      'index, max-snippet:0, max-image-preview:standard, max-video-preview:5',
      '<meta name="robots" content="noindex, max-snippet:-1, max-image-preview:large, max-video-preview:-1">',
      'noindex, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
      'noindex, max-snippet:0, max-image-preview:standard, max-video-preview:5',
    ],
    [
      'index, max-snippet:0, max-image-preview:standard, max-video-preview:5',
      '<meta name="robots" content="noindex, max-snippet:bogus, max-image-preview:bogus, max-video-preview:bogus">',
      'noindex',
      'noindex, max-snippet:0, max-image-preview:standard, max-video-preview:5',
    ],
    [
      'index, unavailable_after: 2031-06-25',
      '<meta name="robots" content="noindex, unavailable_after: bogus">',
      'noindex',
      'noindex, unavailable_after: 2031-06-25',
    ],
    [
      'index, unavailable_after: 20310625T150000Z',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, unavailable_after: 20310625T150000Z',
    ],
    [
      'index, unavailable_after: 20310625T150000Z',
      '<meta name="robots" content="noindex, unavailable_after: 20310625T120000Z">',
      'noindex, unavailable_after: 20310625T120000Z',
      'noindex, unavailable_after: 20310625T120000Z',
    ],
    [
      'googlebot: nofollow, noindex',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, googlebot: nofollow, noindex',
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex"><meta name="robots" content="none">',
      'none',
      'none',
    ],
    [
      'index, follow',
      '<template><svg><title /></svg></template><meta name=robots content=noindex>',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<template><svg><![CDATA[<script>]]></svg></template><meta name=robots content=noindex>',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<template><svg><script><![CDATA[const text = "</script><svg>";]]></script></svg></template><meta name=robots content=noindex>',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<template><svg><style><![CDATA[/* </style><svg> */]]></style></svg></template><meta name=robots content=noindex>',
      'noindex',
      'noindex, follow',
    ],
    [
      ['index, noarchive', 'index, nofollow'],
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, noarchive, nofollow',
    ],
    [
      ['index, follow', 'index, nofollow'],
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, nofollow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="no&#105;ndex">',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<meta name="&#114;obots" content="&#x6e;oindex&comma; nofollow">',
      'noindex, nofollow',
      'noindex, nofollow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex&NonBreakingSpace;">',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex&Tab;">',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, follow',
      '<meta name="robots" content="noindex&NewLine;">',
      'noindex',
      'noindex, follow',
    ],
    [
      'index, unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, unavailable_after: Wed, 25 Jun 2031 15:00:00 GMT',
    ],
  ])('tightens %j with %s', (headerRule, headHtml, expectedMetaRule, expectedNextHeader) => {
    const result = reconcileRobotsHeaderWithMeta(headerRule, headHtml)
    expect(result).toEqual({
      _tag: 'TightenHeader',
      headerRule: Array.isArray(headerRule)
        ? headerRule.join(', ')
        : headerRule,
      metaRule: expectedMetaRule,
      nextHeaderRule: expectedNextHeader,
    })
    if (result._tag === 'TightenHeader') {
      const headers = new Headers()
      headers.set('X-Robots-Tag', result.nextHeaderRule)
      expect(headers.get('x-robots-tag')).toBe(expectedNextHeader)
    }
  })

  it.each([
    [DISABLED_RULE, '<meta name="robots" content="index, follow">', 'index, follow'],
    ['noindex', '<meta name="robots" content="index">', 'index'],
    ['none', '<meta name="robots" content="all">', 'all'],
    [DISABLED_RULE, '<meta name="robots" content="INDEX, FOLLOW">', 'INDEX, FOLLOW'],
  ])('keeps non-indexable header %j when rendered HTML has %s', (headerRule, headHtml, expectedMetaRule) => {
    expect(reconcileRobotsHeaderWithMeta(headerRule, headHtml)).toEqual({
      _tag: 'KeepNoIndexHeader',
      headerRule,
      metaRule: expectedMetaRule,
    })
  })

  it.each([
    [ENABLED_RULE, '<meta name="robots" content="index, follow">'],
    [ENABLED_RULE, '<meta name="robots" content="no\u200Bindex">'],
    [ENABLED_RULE, '<meta name="robots" content="no&#8203;index">'],
    [ENABLED_RULE, '<meta name="robots" content="noindex&TAB;">'],
    [ENABLED_RULE, '<meta name="robots" content="noindex&newline;">'],
    [ENABLED_RULE, '<meta name="robots" data-production-content="noindex" content="index, follow">'],
    [ENABLED_RULE, '<meta data-name="robots" content="noindex">'],
    [ENABLED_RULE, '<meta name="googlebot" content="noindex">'],
    [ENABLED_RULE, '<meta name="description" content="noindex">'],
    [ENABLED_RULE, '<!-- <meta name="robots" content="noindex"> -->'],
    [ENABLED_RULE, '<script>const tag = \'<meta name="robots" content="noindex">\'</script>'],
    [ENABLED_RULE, '<script><!-- <script></script><meta name="robots" content="noindex"> --></script>'],
    [ENABLED_RULE, '<script><!-- <script></script\u00A0></script><meta name=robots content=noindex> --></script>'],
    [ENABLED_RULE, '<script type="application/ld+json">{"example":"<meta name=\\"robots\\" content=\\"noindex\\">"}</script>'],
    [ENABLED_RULE, '<script type=application/json data-path=/docs/>{"example":"<meta name=\'robots\' content=\'noindex\'>"}</script>'],
    [ENABLED_RULE, '<script />{"example":"<meta name=\'robots\' content=\'noindex\'>"}</script>'],
    [ENABLED_RULE, '<style>/* <meta name="robots" content="noindex"> */</style>'],
    [ENABLED_RULE, '<style data-path=/docs/>/* <meta name="robots" content="noindex"> */</style>'],
    [ENABLED_RULE, '<title><meta name="robots" content="noindex"></title>'],
    [ENABLED_RULE, '<noscript><meta name="robots" content="noindex"></noscript>'],
    [ENABLED_RULE, '<noscript data-path=/docs/><meta name="robots" content="noindex"></noscript>'],
    [ENABLED_RULE, '<template><meta name="robots" content="noindex"></template>'],
    [ENABLED_RULE, '<template data-path=/docs/><meta name="robots" content="noindex"></template>'],
    [ENABLED_RULE, '<template><template></template><meta name="robots" content="noindex"></template>'],
    [ENABLED_RULE, '<link rel="canonical" data-example=\'<meta name="robots" content="noindex">\'>'],
    [ENABLED_RULE, ''],
    [DISABLED_RULE, '<meta name="robots" content="noindex, nofollow">'],
    [DISABLED_RULE, '<meta name="robots" content="noindex">'],
    [DISABLED_RULE, '<meta name="robots" content="noai">'],
    [DISABLED_RULE, '<meta name="robots" content="index"><meta name="robots" content="noindex">'],
  ])('treats header %j and HTML %s as aligned', (headerRule, headHtml) => {
    expect(reconcileRobotsHeaderWithMeta(headerRule, headHtml)).toEqual({
      _tag: 'Aligned',
    })
  })

  it('accepts pre-resolved meta directive arrays directly', () => {
    expect(reconcileRobotsHeaderWithMeta('index, follow', ['noindex'])).toEqual({
      _tag: 'TightenHeader',
      headerRule: 'index, follow',
      metaRule: 'noindex',
      nextHeaderRule: 'noindex, follow',
    })
  })

  it('normalizes Unicode whitespace for HTTP header safety', () => {
    expect(normalizeRobotsHeaderValue('noindex,\u202Fnofollow')).toBe('noindex, nofollow')
  })

  it('preserves explicit route restrictions when a page sets an unscoped noindex header', () => {
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex, noarchive', 'index, nofollow')).toBe('noindex, noarchive, nofollow')
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex, follow', 'index, nofollow')).toBe('noindex, nofollow')
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex, max-snippet:50', 'index, max-snippet:0')).toBe('noindex, max-snippet:0')
    expect(mergeRobotsHeaderWithConfiguredRestrictions('noindex', ENABLED_RULE)).toBeUndefined()
    expect(mergeRobotsHeaderWithConfiguredRestrictions('none', 'index, nofollow')).toBeUndefined()
  })
})
