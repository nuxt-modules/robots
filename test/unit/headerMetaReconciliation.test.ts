import { describe, expect, it } from 'vitest'
import { isNoIndexRule, reconcileRobotsHeaderWithMeta } from '../../src/util'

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
    ['<meta name="robots" content="noindex">', 'noindex'],
    ['<meta name="robots" content="noindex, nofollow">', 'noindex, nofollow'],
    ['<meta name="robots" content="none">', 'none'],
    ['<meta name="robots" content="NOINDEX, FOLLOW">', 'NOINDEX, FOLLOW'],
    ['<meta content=\'noindex\' name=\'robots\'>', 'noindex'],
    ['<meta name="robots" content="index, follow"><meta name="robots" content="noindex">', 'noindex'],
  ])('tightens an indexable header when rendered HTML has %s', (headHtml, expectedMetaRule) => {
    expect(reconcileRobotsHeaderWithMeta(ENABLED_RULE, headHtml)).toEqual({
      _tag: 'TightenHeader',
      headerRule: ENABLED_RULE,
      metaRule: expectedMetaRule,
    })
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
})
