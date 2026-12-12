import { describe, expect, test } from 'vitest'
import Fuse from '../dist/fuse.mjs'

const terms = ['java', 'ruby', 'perl', 'bash']
const texts = [
  'java ruby xerl xash',
  'xava xuby perl bash',
  'java bash',
  'java bash'
]

function permutations(values) {
  if (!values.length) return [[]]
  return values.flatMap((value, index) =>
    permutations(values.filter((_, i) => i !== index)).map((rest) => [
      value,
      ...rest
    ])
  )
}

const queries = permutations(terms).map((order) => order.join(' '))

describe('token-search word order', () => {
  test.each(['any', 'all'])(
    'preserves results, highlights and top-1 for tokenMatch: %s',
    (tokenMatch) => {
      for (const docs of [texts, texts.map((title) => ({ title }))]) {
        const fuse = new Fuse(docs, {
          keys: typeof docs[0] === 'string' ? [] : ['title'],
          useTokenSearch: true,
          tokenMatch,
          includeScore: true,
          includeMatches: true
        })
        const expected = fuse.search(queries[0])
        expect(expected).toHaveLength(tokenMatch === 'all' ? 2 : 4)

        for (const query of queries) {
          expect(fuse.search(query)).toEqual(expected)
          expect(fuse.search(query, { limit: 1 })).toEqual(expected.slice(0, 1))
        }
      }
    }
  )

  test('preserves keyed and keyless logical token queries', () => {
    const fuse = new Fuse(
      texts.map((title) => ({ title })),
      {
        keys: ['title'],
        useTokenSearch: true,
        tokenMatch: 'all',
        includeScore: true,
        includeMatches: true
      }
    )
    const expected = fuse.search(queries[0])

    for (const query of queries) {
      expect(fuse.search({ title: query })).toEqual(expected)
      expect(fuse.search({ $and: [query] })).toEqual(expected)
    }
  })

  test('preserves ordering with a custom comparator', () => {
    const fuse = new Fuse(texts, {
      useTokenSearch: true,
      includeScore: true,
      includeMatches: true,
      sortFn: (a, b) => a.score - b.score || b.idx - a.idx
    })
    const expected = fuse.search(queries[0])

    for (const query of queries) {
      expect(fuse.search(query)).toEqual(expected)
      expect(fuse.search(query, { limit: 1 })).toEqual(expected.slice(0, 1))
    }
  })

  test('does not mutate an array returned by a custom tokenizer', () => {
    const returnedTerms = terms.slice()
    const fuse = new Fuse(texts, {
      useTokenSearch: true,
      tokenize: (text) =>
        text === 'languages' ? returnedTerms : text.split(/\s+/)
    })

    expect(fuse.search('languages')).toHaveLength(4)
    expect(returnedTerms).toEqual(terms)
  })

  test('retains single-term matching and repeated-term weighting', () => {
    const fuse = new Fuse(['ruby', 'java', 'perl'], {
      useTokenSearch: true,
      includeScore: true,
      threshold: 0
    })

    expect(fuse.search('java').map((result) => result.item)).toEqual(['java'])
    const expected = fuse.search('java java ruby')
    expect(expected.map((result) => result.item)).toEqual(['java', 'ruby'])
    expect(expected[0].score).toBeLessThan(
      fuse.search('java ruby').find((result) => result.item === 'java').score
    )
    expect(fuse.search('ruby java java')).toEqual(expected)
    expect(fuse.search('java ruby java')).toEqual(expected)
  })

  test('preserves AND coverage beyond the 31-term mask', () => {
    const fuse = new Fuse(texts, {
      useTokenSearch: true,
      tokenMatch: 'all',
      includeScore: true,
      includeMatches: true
    })
    const repeated = terms.flatMap((term) => Array(8).fill(term))
    const expected = fuse.search(repeated.join(' '))

    expect(expected).toHaveLength(2)
    expect(fuse.search(repeated.reverse().join(' '))).toEqual(expected)
  })

  test('retains phrase order outside token search and in explicit fuzzy leaves', () => {
    const phrases = [queries[0], queries[queries.length - 1]]
    const fuse = new Fuse(phrases, { threshold: 0 })
    const extended = new Fuse(
      phrases.map((title) => ({ title })),
      {
        keys: ['title'],
        useExtendedSearch: true,
        useTokenSearch: true,
        threshold: 0
      }
    )

    for (const phrase of phrases) {
      expect(fuse.search(phrase).map((result) => result.item)).toEqual([phrase])
      expect(
        extended
          .search({ title: { $fuzzy: phrase } })
          .map((result) => result.item.title)
      ).toEqual([phrase])
    }
  })
})
