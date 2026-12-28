import Fuse from '../dist/fuse.mjs'

describe('highlight ranges', () => {
  // Spreading one argument per range into push exceeds the engine's call limit.
  test.each([
    ['fuzzy', 'a', {}],
    ['extended', "'a", { useExtendedSearch: true }],
    ['token', 'a', { useTokenSearch: true }]
  ])('keeps long lists of %s matches', (_, query, options) => {
    const count = 160000
    const fuse = new Fuse(['a '.repeat(count)], {
      ...options,
      includeMatches: true
    })
    const { indices } = fuse.search(query)[0].matches[0]
    expect(indices).toHaveLength(count)
    expect(indices[0]).toEqual([0, 0])
    expect(indices[count - 1]).toEqual([2 * count - 2, 2 * count - 2])
  })

  test('coalesces adjacent occurrences of a single include term', () => {
    const result = Fuse.match("'ab", 'abab ab', {
      useExtendedSearch: true,
      includeMatches: true
    })
    expect(result.indices).toEqual([
      [0, 3],
      [5, 6]
    ])
  })

  test('merges interleaved, overlapping and adjacent ranges in text order', () => {
    const result = Fuse.match("'de 'bc 'ab", 'abcde de ab bcde', {
      useExtendedSearch: true,
      includeMatches: true
    })
    expect(result.indices).toEqual([
      [0, 4],
      [6, 7],
      [9, 10],
      [12, 15]
    ])
  })
})
