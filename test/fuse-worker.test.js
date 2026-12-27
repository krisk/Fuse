// Unit tests for FuseWorker — mocks the Worker global so we can verify
// the sharding/refIndex rewrite logic without spawning real workers.

import { describe, test, expect, beforeAll, afterAll } from 'vitest'
import * as ErrorMsg from '../src/core/errorMessages'

process.env.EXTENDED_SEARCH_ENABLED = 'true'
process.env.TOKEN_SEARCH_ENABLED = 'true'

const { default: Fuse } = await import('../src/entry')
const { default: FuseWorker } = await import('../src/workers/FuseWorker')

// Mock Worker: each instance owns a real Fuse over its assigned chunk and
// responds to init / search / add / setCollection messages synchronously.
class MockWorker {
  constructor() {
    this._fuse = null
    this.onmessage = null
    this.onerror = null
    MockWorker.instances.push(this)
  }

  postMessage(msg) {
    queueMicrotask(() => this._handle(msg))
  }

  _handle({ id, method, args }) {
    try {
      let result
      switch (method) {
        case 'init': {
          this._fuse = new Fuse(args[0], args[1])
          result = true
          break
        }
        case 'search':
          result = this._fuse.search(args[0], args[1])
          break
        case 'add':
          this._fuse.add(args[0])
          result = true
          break
        case 'setCollection':
          this._fuse.setCollection(args[0])
          result = true
          break
      }
      this.onmessage?.({ data: { id, result } })
    } catch (err) {
      this.onmessage?.({ data: { id, error: err.message } })
    }
  }

  terminate() {}
}

MockWorker.instances = []

class DeferredSearchWorker extends MockWorker {
  _handle({ id, method, args }) {
    if (method !== 'search') {
      super._handle({ id, method, args })
      return
    }

    try {
      const result = this._fuse.search(args[0], args[1])
      DeferredSearchWorker.responses.push(() => {
        this.onmessage?.({ data: { id, result } })
      })
    } catch (err) {
      DeferredSearchWorker.responses.push(() => {
        this.onmessage?.({ data: { id, error: err.message } })
      })
    }
  }

  static flush() {
    const responses = DeferredSearchWorker.responses.splice(0)
    responses.forEach((respond) => respond())
  }
}

DeferredSearchWorker.responses = []

class FailFirstInitWorker extends MockWorker {
  constructor() {
    super()
    this.terminated = false
  }

  _handle(message) {
    if (message.method === 'init' && FailFirstInitWorker.failures > 0) {
      FailFirstInitWorker.failures -= 1
      this.onmessage?.({
        data: { id: message.id, error: 'worker initialization failed' }
      })
      return
    }

    super._handle(message)
  }

  terminate() {
    this.terminated = true
  }
}

FailFirstInitWorker.failures = 0

const Books = [
  { title: "Old Man's War", author: 'Scalzi' },
  { title: 'The Lock Artist', author: 'Hamilton' },
  { title: 'HTML5', author: 'Sharp' },
  { title: 'A Brief History of Time', author: 'Hawking' },
  { title: 'The Shock of the Fall', author: 'Filer' },
  { title: 'The Great Gatsby', author: 'Fitzgerald' },
  { title: 'The DaVinci Code', author: 'Brown' },
  { title: 'Angels & Demons', author: 'Brown' },
  { title: 'The Rosie Project', author: 'Simsion' }
]

describe('FuseWorker sharding', () => {
  let originalWorker

  beforeAll(() => {
    originalWorker = globalThis.Worker
    globalThis.Worker = MockWorker
  })

  afterAll(() => {
    globalThis.Worker = originalWorker
  })

  test('search results carry global refIndex, not shard-local', async () => {
    MockWorker.instances = []
    const fw = new FuseWorker(
      Books,
      { keys: ['title', 'author'], includeScore: true },
      { numWorkers: 3 }
    )

    const results = await fw.search('brown')

    // Both "Brown" author entries should be found
    const titles = results.map((r) => r.item.title).sort()
    expect(titles).toEqual(['Angels & Demons', 'The DaVinci Code'])

    // refIndex must point back to Books (global)
    for (const r of results) {
      expect(Books[r.refIndex]).toBe(r.item)
    }

    fw.terminate()
  })

  test('forwards matchAlgorithm to the workers', async () => {
    // With distance 5, 'javascript' at index 4 only matches under myers.
    const docs = [{ title: 'the javascript handbook' }, { title: 'other' }]
    const run = async (matchAlgorithm) => {
      MockWorker.instances = []
      const fw = new FuseWorker(
        docs,
        { keys: ['title'], distance: 5, matchAlgorithm },
        { numWorkers: 2 }
      )
      const results = await fw.search('javascript')
      fw.terminate()
      return results.length
    }
    expect(await run('myers')).toBe(1)
    expect(await run('bitap')).toBe(0)
  })

  test('add() appends globally and subsequent search returns correct refIndex', async () => {
    MockWorker.instances = []
    const fw = new FuseWorker(
      Books.slice(),
      { keys: ['title', 'author'] },
      { numWorkers: 3 }
    )

    // Prime workers
    await fw.search('xyz')

    const newDoc = { title: 'Brown Bear', author: 'Someone' }
    await fw.add(newDoc)

    const results = await fw.search('brown')
    const added = results.find((r) => r.item.title === 'Brown Bear')
    expect(added).toBeDefined()
    // Added doc's refIndex should equal its global append position
    expect(added.refIndex).toBe(Books.length)

    fw.terminate()
  })

  test.each([null, undefined])(
    'add(%s) before initialization does not spawn workers',
    async (doc) => {
      MockWorker.instances = []
      const fw = new FuseWorker(['alpha'], {}, { numWorkers: 2 })
      await fw.add(doc)
      expect(MockWorker.instances).toHaveLength(0)
      expect(await fw.search('')).toEqual([{ item: 'alpha', refIndex: 0 }])
      fw.terminate()
    }
  )

  test.each([1, 3])(
    'nullish additions preserve single-thread results with %s workers',
    async (numWorkers) => {
      const docs = ['alpha', 'beta', 'gamma']
      const options = { includeMatches: true, includeScore: true, threshold: 0 }
      const fw = new FuseWorker(docs, options, { numWorkers })
      const fuse = new Fuse(docs.slice(), options)
      await fw.search('alpha')
      for (const doc of [null, undefined, 'delta', null, 'epsilon']) {
        await fw.add(doc)
        fuse.add(doc)
      }
      for (const query of ['', 'delta', 'epsilon', 'alpha']) {
        expect(await fw.search(query)).toEqual(fuse.search(query))
      }
      fw.terminate()
    }
  )

  test('falsy but defined additions are not skipped', async () => {
    const docs = [{ name: 'alpha' }]
    const options = { keys: ['name'], threshold: 0 }
    const fw = new FuseWorker(docs, options, { numWorkers: 3 })
    const fuse = new Fuse(docs.slice(), options)
    for (const doc of [null, '', 0, false, { name: 'beta' }]) {
      await fw.add(doc)
      fuse.add(doc)
    }
    expect(await fw.search('')).toEqual(fuse.search(''))
    expect(await fw.search('beta')).toEqual(fuse.search('beta'))
    fw.terminate()
  })

  test('interleaved search/add/setCollection keeps refIndex consistent', async () => {
    MockWorker.instances = []
    const initial = Books.slice(0, 4)
    const fw = new FuseWorker(
      initial,
      { keys: ['title', 'author'] },
      { numWorkers: 2 }
    )

    const globalDocs = initial.slice()

    // Round 1: search before any add
    let results = await fw.search('war')
    for (const r of results) {
      expect(globalDocs[r.refIndex]).toBe(r.item)
    }

    // Round 2: add two docs, then search
    const added1 = { title: 'War Stories', author: 'Writer A' }
    const added2 = { title: 'Peace and War', author: 'Writer B' }
    await fw.add(added1)
    globalDocs.push(added1)
    await fw.add(added2)
    globalDocs.push(added2)

    results = await fw.search('war')
    for (const r of results) {
      expect(globalDocs[r.refIndex]).toBe(r.item)
    }
    // Specifically, the added docs must map to their append positions
    const a1 = results.find((r) => r.item === added1)
    const a2 = results.find((r) => r.item === added2)
    expect(a1?.refIndex).toBe(initial.length)
    expect(a2?.refIndex).toBe(initial.length + 1)

    // Round 3: setCollection resets, then add and search again
    const reset = Books.slice(4, 7)
    await fw.setCollection(reset)
    const globalDocs2 = reset.slice()

    const added3 = { title: 'Brown Ale', author: 'Brewer' }
    await fw.add(added3)
    globalDocs2.push(added3)

    results = await fw.search('brown')
    for (const r of results) {
      expect(globalDocs2[r.refIndex]).toBe(r.item)
    }
    const a3 = results.find((r) => r.item === added3)
    expect(a3?.refIndex).toBe(reset.length)

    fw.terminate()
  })

  test('setCollection rebuilds mapping so refIndex matches new collection', async () => {
    MockWorker.instances = []
    const fw = new FuseWorker(
      Books,
      { keys: ['title', 'author'] },
      { numWorkers: 2 }
    )
    await fw.search('xyz') // force init

    const newDocs = [
      { title: 'Alpha', author: 'A' },
      { title: 'Bravo', author: 'B' },
      { title: 'Charlie Brown', author: 'C' },
      { title: 'Delta', author: 'D' },
      { title: 'Brown Fox', author: 'E' }
    ]

    await fw.setCollection(newDocs)

    const results = await fw.search('brown')
    for (const r of results) {
      expect(newDocs[r.refIndex]).toBe(r.item)
    }

    fw.terminate()
  })

  test('failed setCollection cannot leave a mix of old and new shards', async () => {
    MockWorker.instances = []
    const docs = ['old-a', 'old-b']
    const fw = new FuseWorker(docs, {}, { numWorkers: 2 })
    const original = await fw.search('')

    // One worker accepts the new data before the other fails to clone it.
    const second = MockWorker.instances[1]
    const post = second.postMessage.bind(second)
    second.postMessage = (msg) => {
      if (msg.method === 'setCollection') {
        second.postMessage = post
        throw new DOMException('Cannot clone replacement', 'DataCloneError')
      }
      post(msg)
    }

    await expect(fw.setCollection(['new-a', 'new-b'])).rejects.toThrow(
      'Cannot clone replacement'
    )
    expect(await fw.search('')).toEqual(original)
    fw.terminate()
    expect(await fw.search('')).toEqual(original)
    fw.terminate()
  })

  test('an earlier failure does not roll back a later replacement', async () => {
    MockWorker.instances = []
    const fw = new FuseWorker(['old'], {}, { numWorkers: 2 })
    await fw.search('')
    const first = MockWorker.instances[0]
    const post = first.postMessage.bind(first)
    first.postMessage = () => {
      first.postMessage = post
      throw new Error('failed replacement')
    }

    const failed = fw.setCollection(['invalid'])
    const latest = fw.setCollection(['latest'])
    await expect(failed).rejects.toThrow('failed replacement')
    await latest
    expect((await fw.search('')).map((r) => r.item)).toEqual(['latest'])
    fw.terminate()
  })

  test('an in-flight search keeps its refIndex mapping during setCollection', async () => {
    MockWorker.instances = []
    DeferredSearchWorker.responses = []
    globalThis.Worker = DeferredSearchWorker
    const fw = new FuseWorker(
      Books,
      { keys: ['title', 'author'] },
      { numWorkers: 2 }
    )

    try {
      const searchPromise = fw.search('brown')

      for (
        let i = 0;
        i < 10 && DeferredSearchWorker.responses.length < 2;
        i += 1
      ) {
        await Promise.resolve()
      }
      expect(DeferredSearchWorker.responses).toHaveLength(2)

      await fw.setCollection([{ title: 'Replacement', author: 'New' }])
      DeferredSearchWorker.flush()

      const results = await searchPromise
      expect(results.map((result) => result.item.title).sort()).toEqual([
        'Angels & Demons',
        'The DaVinci Code'
      ])
      for (const result of results) {
        expect(Books[result.refIndex]).toBe(result.item)
      }
    } finally {
      fw.terminate()
      globalThis.Worker = MockWorker
    }
  })

  test('cleans up and retries after worker initialization fails', async () => {
    MockWorker.instances = []
    FailFirstInitWorker.failures = 1
    globalThis.Worker = FailFirstInitWorker
    const fw = new FuseWorker(
      Books,
      { keys: ['title', 'author'] },
      { numWorkers: 2 }
    )

    try {
      await expect(fw.search('brown')).rejects.toThrow(
        'worker initialization failed'
      )

      const failedWorkers = MockWorker.instances.slice()
      expect(failedWorkers).toHaveLength(2)
      expect(failedWorkers.every((worker) => worker.terminated)).toBe(true)
      // Discarded workers are detached, so a late event can't settle calls
      // that belong to the next set of workers.
      expect(
        failedWorkers.every(
          (worker) => worker.onerror === null && worker.onmessage === null
        )
      ).toBe(true)

      const results = await fw.search('brown')

      expect(MockWorker.instances).toHaveLength(4)
      expect(results.map((result) => result.item.title).sort()).toEqual([
        'Angels & Demons',
        'The DaVinci Code'
      ])
    } finally {
      fw.terminate()
      globalThis.Worker = MockWorker
    }
  })
})

describe('FuseWorker ordering parity with Fuse', () => {
  let originalWorker

  beforeAll(() => {
    originalWorker = globalThis.Worker
    globalThis.Worker = MockWorker
  })

  afterAll(() => {
    globalThis.Worker = originalWorker
  })

  // refIndex is the only stable identifier — score is stripped when
  // includeScore: false, so we compare the ordering by refIndex.
  const refIndices = (results) => results.map((r) => r.refIndex)

  test('default search order matches Fuse when includeScore is false', async () => {
    MockWorker.instances = []
    const opts = { keys: ['title', 'author'] }
    const fw = new FuseWorker(Books, opts, { numWorkers: 3 })
    const fuse = new Fuse(Books, opts)

    const fwResults = await fw.search('the')
    const fuseResults = fuse.search('the')

    // None of the worker results carry a score (includeScore default is false)
    for (const r of fwResults) {
      expect(r.score).toBeUndefined()
    }
    expect(refIndices(fwResults)).toEqual(refIndices(fuseResults))

    fw.terminate()
  })

  test('equal-score ties fall back to global refIndex, not shard order', async () => {
    MockWorker.instances = []
    // Build a collection where multiple docs match identically — exact-match
    // queries on `useExtendedSearch` produce score 0 for every hit, so any
    // surviving order has to come from the (score, idx) tie-break.
    const docs = [
      { tag: 'apple' },
      { tag: 'banana' },
      { tag: 'apple' },
      { tag: 'cherry' },
      { tag: 'apple' },
      { tag: 'date' },
      { tag: 'apple' },
      { tag: 'fig' },
      { tag: 'apple' }
    ]
    const opts = { keys: ['tag'], useExtendedSearch: true, includeScore: true }
    const fw = new FuseWorker(docs, opts, { numWorkers: 4 })
    const fuse = new Fuse(docs, opts)

    const fwResults = await fw.search('=apple')
    const fuseResults = fuse.search('=apple')

    // All matches share the same (very small) score — tie-break is the only
    // thing that determines order.
    const scores = new Set(fwResults.map((r) => r.score))
    expect(scores.size).toBe(1)
    expect(refIndices(fwResults)).toEqual(refIndices(fuseResults))
    expect(refIndices(fwResults)).toEqual([0, 2, 4, 6, 8])

    fw.terminate()
  })

  test('post-add() search ordering matches Fuse after the same adds', async () => {
    MockWorker.instances = []
    const opts = { keys: ['title', 'author'] }
    const fw = new FuseWorker(Books.slice(), opts, { numWorkers: 3 })
    const fuse = new Fuse(Books.slice(), opts)

    const newDocs = [
      { title: 'Brown Bear', author: 'X' },
      { title: 'The Brown Sisters', author: 'Y' }
    ]
    for (const d of newDocs) {
      await fw.add(d)
      fuse.add(d)
    }

    const fwResults = await fw.search('brown')
    const fuseResults = fuse.search('brown')
    expect(refIndices(fwResults)).toEqual(refIndices(fuseResults))

    fw.terminate()
  })

  test('post-setCollection() search ordering matches Fuse', async () => {
    MockWorker.instances = []
    const opts = { keys: ['title', 'author'] }
    const fw = new FuseWorker(Books, opts, { numWorkers: 3 })
    const fuse = new Fuse(Books, opts)

    const reset = [
      { title: 'Brown Sugar', author: 'A' },
      { title: 'Charlie Brown', author: 'B' },
      { title: 'Brown Fox', author: 'C' },
      { title: 'Greenhouse', author: 'D' },
      { title: 'Browser History', author: 'E' }
    ]

    await fw.setCollection(reset)
    fuse.setCollection(reset)

    const fwResults = await fw.search('brown')
    const fuseResults = fuse.search('brown')
    expect(refIndices(fwResults)).toEqual(refIndices(fuseResults))

    fw.terminate()
  })

  test('shouldSort: false returns global collection order before any add()', async () => {
    MockWorker.instances = []
    const opts = { keys: ['title', 'author'], shouldSort: false }
    const fw = new FuseWorker(Books, opts, { numWorkers: 4 })

    const results = await fw.search('the')
    const ordered = refIndices(results)
    expect(ordered).toEqual([...ordered].sort((a, b) => a - b))
    // Sanity: all returned items match the global collection at the indices
    for (const r of results) {
      expect(Books[r.refIndex]).toBe(r.item)
    }

    fw.terminate()
  })

  test('shouldSort: false returns global collection order after add()', async () => {
    MockWorker.instances = []
    const opts = { keys: ['title', 'author'], shouldSort: false }
    const fw = new FuseWorker(Books.slice(), opts, { numWorkers: 4 })
    const local = Books.slice()

    // Round-robin add across shards. With the old code, shard order would
    // surface in the merged results — the new code restores global order.
    const newDocs = [
      { title: 'Brown One', author: 'A' },
      { title: 'Brown Two', author: 'B' },
      { title: 'Brown Three', author: 'C' },
      { title: 'Brown Four', author: 'D' },
      { title: 'Brown Five', author: 'E' }
    ]
    for (const d of newDocs) {
      await fw.add(d)
      local.push(d)
    }

    const results = await fw.search('brown')
    const ordered = refIndices(results)
    expect(ordered).toEqual([...ordered].sort((a, b) => a - b))
    for (const r of results) {
      expect(local[r.refIndex]).toBe(r.item)
    }

    fw.terminate()
  })

  test('shouldSort: false returns global collection order after setCollection()', async () => {
    MockWorker.instances = []
    const opts = { keys: ['title', 'author'], shouldSort: false }
    const fw = new FuseWorker(Books, opts, { numWorkers: 4 })
    await fw.search('xyz') // force init

    const reset = [
      { title: 'Brown 0', author: 'A' },
      { title: 'Green 1', author: 'B' },
      { title: 'Brown 2', author: 'C' },
      { title: 'Brown 3', author: 'D' },
      { title: 'Yellow 4', author: 'E' },
      { title: 'Brown 5', author: 'F' },
      { title: 'Brown 6', author: 'G' }
    ]
    await fw.setCollection(reset)

    const results = await fw.search('brown')
    const ordered = refIndices(results)
    expect(ordered).toEqual([...ordered].sort((a, b) => a - b))
    for (const r of results) {
      expect(reset[r.refIndex]).toBe(r.item)
    }

    fw.terminate()
  })
})

describe('FuseWorker rejects function-valued options', () => {
  let originalWorker

  beforeAll(() => {
    originalWorker = globalThis.Worker
    globalThis.Worker = MockWorker
  })

  afterAll(() => {
    globalThis.Worker = originalWorker
  })

  test('throws when sortFn is a function', () => {
    expect(
      () =>
        new FuseWorker(Books, {
          keys: ['title'],
          sortFn: (a, b) => a.score - b.score
        })
    ).toThrowError(/sortFn/)
  })

  test('throws when top-level getFn is a function', () => {
    expect(
      () =>
        new FuseWorker(Books, {
          keys: ['title'],
          getFn: (obj, path) => obj[path]
        })
    ).toThrowError(/getFn/)
  })

  test('throws when keys[].getFn is a function and names the offending key', () => {
    expect(
      () =>
        new FuseWorker(Books, {
          keys: ['title', { name: 'author', getFn: (obj) => obj.author }]
        })
    ).toThrowError(/keys\[author\]\.getFn/)
  })

  test('does not throw when key.name is an array path (no getFn)', () => {
    expect(
      () =>
        new FuseWorker([{ a: { b: 'x' } }], {
          keys: [{ name: ['a', 'b'] }]
        })
    ).not.toThrow()
  })

  test('throws on function-form tokenize even with useTokenSearch off (cloneability check)', () => {
    // The rejection is about structured-cloneability across postMessage,
    // not whether token search is on — so it fires regardless of the flag.
    expect(
      () =>
        new FuseWorker(Books, {
          keys: ['title'],
          useTokenSearch: false,
          tokenize: (text) => text.split(/\s+/)
        })
    ).toThrowError(/tokenize/)
  })

  test('does not throw when tokenize is a regex (structured-cloneable)', () => {
    expect(
      () =>
        new FuseWorker(Books, {
          keys: ['title'],
          tokenize: /[\w.+-]+/g
        })
    ).not.toThrow()
  })

  test('throws when useTokenSearch is true', () => {
    // Token search needs global corpus stats; per-shard stats would diverge
    // from single-thread Fuse, so FuseWorker rejects it upfront.
    expect(
      () => new FuseWorker(Books, { keys: ['title'], useTokenSearch: true })
    ).toThrowError(/useTokenSearch/)
  })

  test.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'throws when numWorkers is %s',
    (numWorkers) => {
      expect(
        () => new FuseWorker(Books, { keys: ['title'] }, { numWorkers })
      ).toThrowError(ErrorMsg.FUSE_WORKER_INVALID_NUM_WORKERS)
    }
  )
})
