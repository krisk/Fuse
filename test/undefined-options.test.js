import Fuse from '../dist/fuse.mjs'

// An option passed as `undefined` means "not set", so it must behave exactly
// like leaving the option out.

const docs = [
  { title: 'The Lock Artist' },
  { title: 'Lock' },
  { title: 'A Lock of hair' }
]
const base = { keys: ['title'], includeScore: true, includeMatches: true }

describe('options passed as undefined', () => {
  test.each(Object.keys(Fuse.config))(
    '%s falls back to its default',
    (name) => {
      const expected = { ...base }
      delete expected[name]

      const omitted = new Fuse(docs, expected)
      const undef = new Fuse(docs, { ...base, [name]: undefined })

      expect(undef.search('lock')).toEqual(omitted.search('lock'))
      expect(undef.search('lock', { limit: 2 })).toEqual(
        omitted.search('lock', { limit: 2 })
      )
      expect(undef.search({ title: 'lock' })).toEqual(
        omitted.search({ title: 'lock' })
      )
    }
  )

  test('shouldSort: undefined still returns the best match first', () => {
    const fuse = new Fuse(docs, { keys: ['title'], shouldSort: undefined })

    expect(fuse.search('lock').map((r) => r.item.title)).toEqual([
      'Lock',
      'A Lock of hair',
      'The Lock Artist'
    ])
    expect(fuse.search('lock', { limit: 1 })[0].item.title).toBe('Lock')
  })

  test('keys: undefined searches a list of strings', () => {
    const fuse = new Fuse(['apple', 'orange'], { keys: undefined })

    expect(fuse.search('orange').map((r) => r.item)).toEqual(['orange'])
  })

  test('falsy values that are not undefined are kept', () => {
    const fuse = new Fuse(docs, {
      keys: ['title'],
      shouldSort: false,
      minMatchCharLength: 0
    })

    expect(fuse.search('lock').map((r) => r.refIndex)).toEqual([0, 1, 2])
  })
})
