import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deltas, sliceDays } from './fearGreedHistory'
import { zoneOf } from './fearGreedZones'

const DAY_MS = 24 * 60 * 60 * 1000
const NOW = Date.parse('2026-10-20T03:00:00Z') // KST 정오
const history = Array.from({ length: 365 }, (_, i) => ({ date: new Date(NOW - (364 - i) * DAY_MS).toISOString(), value: 50, rating: 'NEUTRAL' }))
const point = (date: string, value: number) => ({ date: `${date}T03:00:01.038742Z`, value, rating: 'GREED' })

describe('sliceDays', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  // KST 오늘 - days일부터 오늘까지(양 끝 포함) — kista-api since 기준과 같다
  it.each([[30, 31], [90, 91]])('%i일이면 %i건을 남긴다', (days, count) => {
    expect(sliceDays(history, days)).toHaveLength(count)
  })
})

describe('deltas', () => {
  it('전일은 직전 기록, 전주는 7일 전 이하 중 가장 최근 기록과 비교한다', () => {
    expect(deltas([point('2026-07-02', 70), point('2026-07-03', 65), point('2026-07-09', 55), point('2026-07-10', 60)])).toEqual({ day: 5, week: -5 })
  })

  it('비교할 기록이 없으면 null이다', () => {
    expect(deltas([])).toEqual({ day: null, week: null })
    expect(deltas([point('2026-07-10', 60)])).toEqual({ day: null, week: null })
  })
})

describe('zoneOf', () => {
  it.each([[0, '극공포'], [24, '극공포'], [25, '공포'], [50, '중립'], [75, '탐욕'], [100, '극탐욕']])('%i → %s', (value, label) => {
    expect(zoneOf(value).label).toBe(label)
  })
})
