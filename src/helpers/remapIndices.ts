import { stripDiacritics } from './diacritics'
import type { RangeTuple } from '../types'

// The parts of a text that stripDiacritics handles independently of each other:
// a character with its combining marks, or letters that NFC composes into one
// character (Hangul jamo and Kirat Rai vowels).
const SEGMENT_RE =
  /(?:[\u1100-\u1112]\p{M}*[\u1161-\u1175]|[\uAC00-\uD7A3])\p{M}*[\u11A8-\u11C2]\p{M}*|[\u1100-\u1112]\p{M}*[\u1161-\u1175]\p{M}*|[\u{16D63}\u{16D67}]\p{M}*(?:\u{16D67}\p{M}*)+|[^]\p{M}*/gu

// The only characters that stripDiacritics makes longer
const EXPANDING_RE =
  /[\u00DF\u1E9E\uFA6C\uFACF\uFAD0\uFAD1\uFAD5-\uFAD7\u{1D15E}-\u{1D164}\u{1D1BB}-\u{1D1C0}]/u

interface NormalizeOptions {
  isCaseSensitive?: boolean
  ignoreDiacritics?: boolean
}

// Match indices are found in the normalized text. Normalizing can change the
// length of a text ('İ' lowercases to two code units, 'ß' becomes 'ss', and
// combining marks are removed), so point them back at the source text.
// Call this only for a match, since the offsets take a pass over the source.
export function remapIndices(
  indices: RangeTuple[],
  source: string,
  text: string,
  { isCaseSensitive, ignoreDiacritics }: NormalizeOptions
): RangeTuple[] {
  // Lowercasing never shortens a text, so without ignoreDiacritics an equal
  // length means equal offsets. With it, an expansion can hide a removal.
  if (
    source === text ||
    (source.length === text.length &&
      !(ignoreDiacritics && EXPANDING_RE.test(source)))
  ) {
    return indices
  }

  // First and last source offset for every code unit of the normalized text
  const starts: number[] = []
  const ends: number[] = []
  let offset = 0

  for (const segment of ignoreDiacritics ? source.match(SEGMENT_RE)! : source) {
    const end = offset + segment.length - 1
    let { length } = segment

    if (ignoreDiacritics) {
      if (length > 1 || segment > '\x7F') {
        length = stripDiacritics(
          isCaseSensitive ? segment : segment.toLowerCase()
        ).length
      }
    } else if (segment === 'İ') {
      // The only character with a lowercase form of another length
      length = 2
    }

    for (let i = 0; i < length; i += 1) {
      starts.push(offset)
      ends.push(end)
    }

    offset = end + 1
  }

  // An inverse match on an empty text has the empty range [0, -1]
  return indices.map(([start, end]) =>
    end < start ? [start, end] : [starts[start], ends[end]]
  )
}
