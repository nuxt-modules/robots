import { describe, expect, it } from 'vitest'
import { isNoIndexRule, normalizeRobotsHeaderValue, reconcileRobotsHeaderWithMeta } from '../../src/util'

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
      'noindex',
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
      'noindex, googlebot: nofollow, googlebot: noimageindex',
    ],
    [
      'otherbot: nofollow, noimageindex, googlebot: nofollow, noimageindex',
      '<meta name="robots" content="noindex">',
      'noindex',
      'noindex, otherbot: nofollow, noimageindex, googlebot: nofollow, noimageindex',
    ],
  ])('tightens %j with %s', (headerRule, headHtml, expectedMetaRule, expectedNextHeader) => {
    const result = reconcileRobotsHeaderWithMeta(headerRule, headHtml)
    expect(result).toEqual({
      _tag: 'TightenHeader',
      headerRule,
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
    [ENABLED_RULE, '<meta name="robots" data-production-content="noindex" content="index, follow">'],
    [ENABLED_RULE, '<meta data-name="robots" content="noindex">'],
    [ENABLED_RULE, '<meta name="googlebot" content="noindex">'],
    [ENABLED_RULE, '<meta name="description" content="noindex">'],
    [ENABLED_RULE, '<!-- <meta name="robots" content="noindex"> -->'],
    [ENABLED_RULE, '<script>const tag = \'<meta name="robots" content="noindex">\'</script>'],
    [ENABLED_RULE, '<script><!-- <script></script><meta name="robots" content="noindex"> --></script>'],
    [ENABLED_RULE, '<script><!-- <script></script\u00A0></script><meta name=robots content=noindex> --></script>'],
    [ENABLED_RULE, '<script type="application/ld+json">{"example":"<meta name=\\"robots\\" content=\\"noindex\\">"}</script>'],
    [ENABLED_RULE, '<style>/* <meta name="robots" content="noindex"> */</style>'],
    [ENABLED_RULE, '<title><meta name="robots" content="noindex"></title>'],
    [ENABLED_RULE, '<noscript><meta name="robots" content="noindex"></noscript>'],
    [ENABLED_RULE, '<template><meta name="robots" content="noindex"></template>'],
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
})
