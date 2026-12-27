import { describe, expect, it } from 'vitest'
import { cycleMarkers } from './BacktestPageContent'

describe('cycleMarkers', () => {
  const dates = (n: number) => Array.from({ length: n }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`)

  it('12개까지는 모두 긋고, 넘으면 추이를 덮지 않게 긋지 않는다', () => {
    expect(cycleMarkers(dates(12))).toHaveLength(12)
    expect(cycleMarkers(dates(13))).toEqual([])
  })
})
