import { describe, expect, it } from 'vitest'
import { parseInactiveDays } from './inactiveDays'

describe('parseInactiveDays', () => {
  it.each([
    ['14', 14],
    ['30', 30],
    [undefined, 7],
    ['5', 7],
    ['abc', 7],
  ])('%s → %s', (raw, expected) => {
    expect(parseInactiveDays(raw)).toBe(expected)
  })
})
