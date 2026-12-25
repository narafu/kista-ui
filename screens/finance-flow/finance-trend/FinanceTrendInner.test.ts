import { describe, expect, it } from 'vitest'
import { inProgressPoints } from './FinanceTrendInner'

const points = (...periods: string[]) => periods.map((period) => ({ period }))

describe('inProgressPoints', () => {
  it.each([
    ['마지막 점이 올해면 그 점만', points('2025', '2026'), ['2026']],
    ['내년을 고르면 올해부터 마지막 점까지', points('2025', '2026', '2027'), ['2026', '2027']],
    ['월간도 이번 달부터', points('2026-11', '2026-12', '2027-01'), ['2026-12', '2027-01']],
    ['월간이면 올해라도 지난 달은 빠진다', points('2026-01', '2026-11'), []],
    ['과거만 보면 없다', points('2024', '2025'), []],
  ])('%s', (_title, input, expected) => {
    expect(inProgressPoints(input, '2026-12-26').map((point) => point.period)).toEqual(expected)
  })
})
