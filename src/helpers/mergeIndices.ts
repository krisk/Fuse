import type { RangeTuple } from '../types'

type Ranges = ReadonlyArray<RangeTuple>

// Each chunk, term or matcher produces sorted, coalesced ranges. Reuse a
// single list as-is. Merge multiple lists in balanced pairs so a long query
// doesn't repeatedly scan a growing prefix. Never spread ranges into push:
// a single document can have more hits than the engine allows arguments.
export function mergeIndices(
  lists: Ranges[],
  start = 0,
  end = lists.length
): Ranges {
  if (start === end) return []
  if (end - start === 1) return lists[start]

  const mid = (start + end) >>> 1
  const left = mergeIndices(lists, start, mid)
  const right = mergeIndices(lists, mid, end)
  const merged: RangeTuple[] = []
  let i = 0
  let j = 0
  while (i < left.length || j < right.length) {
    const curr =
      j === right.length || (i < left.length && left[i][0] <= right[j][0])
        ? left[i++]
        : right[j++]
    const last = merged[merged.length - 1]
    if (last && curr[0] <= last[1] + 1) {
      last[1] = Math.max(last[1], curr[1])
    } else {
      merged.push(curr)
    }
  }
  return merged
}
