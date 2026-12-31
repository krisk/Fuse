// Characters that survive NFD normalization unchanged and need explicit mapping
const NON_DECOMPOSABLE_MAP: Record<string, string> = {
  '\u0142': 'l', // ł
  '\u0141': 'L', // Ł
  '\u0111': 'd', // đ
  '\u0110': 'D', // Đ
  '\u00F8': 'o', // ø
  '\u00D8': 'O', // Ø
  '\u0127': 'h', // ħ
  '\u0126': 'H', // Ħ
  '\u0167': 't', // ŧ
  '\u0166': 'T', // Ŧ
  '\u0131': 'i', // ı
  '\u00DF': 'ss' // ß
}

const NON_DECOMPOSABLE_RE = new RegExp(
  '[' + Object.keys(NON_DECOMPOSABLE_MAP).join('') + ']',
  'g'
)

// Combining marks that Unicode collation ignores when it compares base letters.
// Vowel signs, such as those of Hindi, Bengali, Tamil and Thai, are combining
// marks too, but they are letters: without them दिन (day) and दान (donation)
// are the same word. They must stay out of this list.
const DIACRITICS_RE =
  /[\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0711\u0730-\u074A\u07EB-\u07F3\u07FD\u0818\u0819\u081C-\u0823\u0825-\u0827\u0829-\u082D\u0859-\u085B\u08D3-\u08E1\u08E3-\u0903\u093C\u0951-\u0954\u0981-\u0983\u09BC\u09FE\u0A01-\u0A03\u0A3C\u0A70\u0A71\u0A81-\u0A83\u0ABC\u0AFA-\u0AFF\u0B01-\u0B03\u0B3C\u0B82\u0C00-\u0C04\u0C81-\u0C83\u0CBC\u0D00-\u0D03\u0D82\u0D83\u0E47-\u0E4E\u0EC8-\u0ECD\u0F18\u0F19\u0F35\u0F37\u0F39\u0F3E\u0F3F\u0F7E\u0F7F\u0F82\u0F83\u0F86\u0F87\u0FC6\u1036-\u1038\u135D-\u135F\u17B4\u17B5\u17C6-\u17D1\u17D3\u17DD\u180B-\u180D\u1939-\u193B\u1A74-\u1A7C\u1A7F\u1AB0-\u1ABE\u1B00-\u1B04\u1B34\u1B6B-\u1B73\u1B80-\u1B82\u1BE6\u1C37\u1CD0-\u1CD2\u1CD4-\u1CE8\u1CED\u1CF2-\u1CF4\u1CF7-\u1CF9\u1DC0-\u1DF9\u1DFB-\u1DFF\u20D0-\u20F0\u2CEF-\u2CF1\u2D7F\u2DE0-\u2DFF\u302A-\u302F\u3099\u309A\uA66F-\uA672\uA674-\uA67D\uA69E\uA69F\uA6F0\uA6F1\uA80B\uA880\uA881\uA8C5\uA8E0-\uA8F1\uA92B-\uA92D\uA980-\uA983\uA9B3\uAABF\uAAC1\uABEC\uFB1E\uFE00-\uFE0F\uFE20-\uFE2F]/g

// Pure-ASCII text has nothing to decompose, strip, or map, so every step
// below is the identity on it. Checking up front skips two normalizations
// and two regex passes per text, which dominate ignoreDiacritics searches.
const NON_ASCII_RE = /[^\x00-\x7F]/

export const stripDiacritics: (str: string) => string =
  typeof String.prototype.normalize === 'function'
    ? (str: string) =>
        !NON_ASCII_RE.test(str)
          ? str
          : str
              .normalize('NFD')
              .replace(DIACRITICS_RE, '')
              .replace(NON_DECOMPOSABLE_RE, (ch) => NON_DECOMPOSABLE_MAP[ch])
              // Compose what NFD split but no rule removed, e.g. Hangul syllables
              .normalize('NFC')
    : (str: string) => str
