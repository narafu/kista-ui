import { describe, expect, it } from 'vitest'
import { fmtMonthDay } from './date'
import { dateAxisTickFormatter, fmtKrwAxisTick, krwAxisScale, monthStartTicks } from './axis'

describe('fmtKrwAxisTick', () => {
  it('10만 미만은 눈금이 겹치지 않게 소수 한 자리 만 또는 원 단위로 쓴다', () => {
    expect([12_000, 9_000, 6_000, 3_000, 0].map(fmtKrwAxisTick)).toEqual(['1.2만', '9,000원', '6,000원', '3,000원', '0'])
    expect(fmtKrwAxisTick(15_000)).toBe('1.5만')
  })

  it('10만 이상은 만, 1억 이상은 억 단위', () => {
    expect(fmtKrwAxisTick(1_230_000)).toBe('123만')
    expect(fmtKrwAxisTick(250_000_000)).toBe('2.5억')
  })
})

describe('krwAxisScale', () => {
  const parseAxisLabel = (label: string) => {
    const unit = label.endsWith('억') ? 100_000_000 : label.endsWith('만') ? 10_000 : 1
    return Math.round(Number(label.replace(/[억만원,]/g, '')) * unit)
  }

  it.each([
    ['모든 값이 같다', [2_070_000, 2_070_000]],
    ['만원보다 좁게 움직인다', [2_070_000, 2_071_000]],
    ['값이 하나뿐이다', [2_074_321]],
    ['억 단위에서 조금 움직인다', [420_000_000, 421_000_000]],
    ['1억을 걸친다', [99_900_000, 100_100_000]],
    ['1억 바로 아래에서 멈춰 있다', [99_999_500, 99_999_500]],
    ['1만 바로 아래에서 멈춰 있다', [9_999, 9_999]],
    ['만원 단위에서 2천5백원 간격이 될 폭이다', [2_070_000, 2_079_000]],
    ['억 단위에서 250만원 간격이 될 폭이다', [420_000_000, 429_000_000]],
    ['음수다', [-2_070_000, -2_070_000]],
  ])('%s — 눈금 표기가 겹치지 않고 값 범위를 덮는다', (_, values) => {
    const { domain, ticks } = krwAxisScale(values)
    const labels = ticks!.map(fmtKrwAxisTick)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.length).toBeGreaterThanOrEqual(3)
    // 표기를 되돌린 값이 눈금과 같다(반올림으로 어긋나지 않는다)
    expect(labels.map(parseAxisLabel)).toEqual(ticks)
    expect(domain![0]).toBeLessThanOrEqual(Math.min(...values))
    expect(domain![1]).toBeGreaterThanOrEqual(Math.max(...values))
  })

  it.each([
    ['범위가 넓다', [1_000_000, 3_000_000]],
    ['원 단위로 보이는 값이 넓게 움직인다', [1_000, 4_000]],
    ['값이 없다', []],
  ])('%s — recharts가 고른 눈금을 쓴다', (_, values) => {
    expect(krwAxisScale(values)).toEqual({})
  })
})

describe('dateAxisTickFormatter', () => {
  it('300일을 넘는 범위는 연·월로 쓴다', () => {
    expect(dateAxisTickFormatter(['2025-01-02', '2026-03-15'])('2026-03-15')).toBe('26.03')
  })

  it('해를 넘는 짧은 범위는 연도를 붙인 일자로 쓴다', () => {
    expect(dateAxisTickFormatter(['2025-12-01', '2026-01-20'])('2025-12-28')).toBe('25.12.28')
  })

  it('한 해 안의 짧은 범위는 월·일로 쓴다', () => {
    expect(dateAxisTickFormatter(['2026-03-01', '2026-05-01'])('2026-03-15')).toBe(fmtMonthDay('2026-03-15'))
  })
})

describe('monthStartTicks', () => {
  // 2025-01-01부터 일별 365점
  const daily = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10))

  it('300일을 넘으면 각 달의 첫 날짜만 눈금으로 두어 라벨이 겹치지 않는다', () => {
    const ticks = monthStartTicks(daily)!
    expect(ticks).toHaveLength(12)
    expect(ticks[0]).toBe('2025-01-01')
    const format = dateAxisTickFormatter(daily)
    const labels = ticks.map(format)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('300일 이하면 눈금을 정하지 않는다', () => {
    expect(monthStartTicks(daily.slice(0, 90))).toBeUndefined()
    expect(monthStartTicks([])).toBeUndefined()
  })
})
