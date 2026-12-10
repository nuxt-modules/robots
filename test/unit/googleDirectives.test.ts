import { describe, expect, it } from 'vitest'
import { normaliseRobotsRouteRule, robotsDirectivesFromObject } from '../../src/util'

// https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#directives
describe('google robots directives in object form', () => {
  it('keeps the boolean rules', () => {
    expect(robotsDirectivesFromObject({
      nosnippet: true,
      noimageindex: true,
      notranslate: true,
      indexifembedded: true,
    })).toEqual([
      'nosnippet',
      'noimageindex',
      'notranslate',
      'indexifembedded',
    ])
  })

  it('formats unavailable_after with its date', () => {
    expect(robotsDirectivesFromObject({ noindex: true, unavailable_after: '2027-01-01' }))
      .toEqual(['noindex', 'unavailable_after: 2027-01-01'])
  })

  it('applies a route rule that only sets nosnippet', () => {
    expect(normaliseRobotsRouteRule({
      robots: { nosnippet: true },
    })).toEqual({
      allow: true,
      rule: 'nosnippet',
    })
  })

  it('keeps an indexable page indexable with noimageindex', () => {
    expect(normaliseRobotsRouteRule({
      robots: { index: true, noimageindex: true },
    })).toEqual({
      allow: true,
      rule: 'index, noimageindex',
    })
  })

  it('skips rules set to false', () => {
    expect(robotsDirectivesFromObject({ nosnippet: false, unavailable_after: '' })).toEqual([])
  })
})
