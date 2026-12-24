import Fuse from '../dist/fuse.mjs'
import { stripDiacritics } from '../src/helpers/diacritics'
import { remapIndices } from '../src/helpers/remapIndices'

const highlight = (text, pattern, options) => {
  const fuse = new Fuse([text], {
    includeMatches: true,
    ignoreLocation: true,
    threshold: 0,
    minMatchCharLength: 2,
    ...options
  })
  const [result] = fuse.search(pattern)

  return result.matches[0].indices.map(([start, end]) =>
    text.slice(start, end + 1)
  )
}

describe('Match indices when normalizing changes the length of the text', () => {
  const modes = [
    ['fuzzy search', (word) => word, {}],
    ['fuzzy search with Bitap', (word) => word, { matchAlgorithm: 'bitap' }],
    ['extended search', (word) => `'${word}`, { useExtendedSearch: true }],
    ['token search', (word) => word, { useTokenSearch: true }]
  ]

  describe.each(modes)('%s', (_, query, options) => {
    test('Lowercasing İ', () => {
      expect(highlight('İİİ tren', query('tren'), options)).toEqual(['tren'])
      expect(highlight('DİYARBAKIR', query('yarbak'), options)).toEqual([
        'YARBAK'
      ])
    })

    test.each([
      ['ß', 'Große Straße nach Bonn', 'bonn', 'Bonn'],
      ['part of ß', 'Straße', 'stras', 'Straß'],
      ['a combining mark', 'cafe\u0301 noir', 'noir', 'noir'],
      ['a match on a combining mark', 'un cafe\u0301', 'cafe', 'cafe\u0301'],
      ['ß and a combining mark', 'ße\u0301 noir', 'noir', 'noir'],
      ['ß before a combining mark', 'ß noir e\u0301', 'noir', 'noir'],
      ['İ', 'İİİ tren', 'tren', 'tren'],
      ['decomposed Hangul', '한국어 사전'.normalize('NFD'), '사전', '사전'],
      ['part of decomposed Hangul', '한국어'.normalize('NFD'), '한국', '한국']
    ])('Ignoring diacritics: %s', (_, text, word, expected) => {
      expect(
        highlight(text, query(word), { ...options, ignoreDiacritics: true })
      ).toEqual([
        text.includes(expected) ? expected : expected.normalize('NFD')
      ])
    })
  })

  test('An exact match covers the whole source text', () => {
    expect(highlight('İZMİR', 'i̇zmi̇r')).toEqual(['İZMİR'])
    expect(highlight('İZMİR', '="i̇zmi̇r"', { useExtendedSearch: true })).toEqual(
      ['İZMİR']
    )
  })

  test('Every character keeps the offset of the text after it', () => {
    const wrong = []

    for (let code = 0x80; code < 0x110000; code += 1) {
      // Lone surrogates
      if (code >= 0xd800 && code < 0xe000) continue

      const char = String.fromCodePoint(code)
      const lowered = char.toLowerCase()

      for (const ignoreDiacritics of [false, true]) {
        const length = ignoreDiacritics
          ? stripDiacritics(lowered).length
          : lowered.length

        if (length === char.length) continue

        // The combining mark hides the length change of a character that expands
        const source = `${char}e\u0301b`
        const text = ignoreDiacritics
          ? stripDiacritics(source.toLowerCase())
          : source.toLowerCase()
        const last = text.length - 1
        const [[start, end]] = remapIndices([[last, last]], source, text, {
          ignoreDiacritics
        })

        if (start !== source.length - 1 || end !== start) {
          wrong.push(code.toString(16))
        }
      }
    }

    expect(wrong).toEqual([])
  })
})
