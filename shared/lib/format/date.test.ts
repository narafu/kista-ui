import { afterEach, describe, expect, it, vi } from 'vitest'
import { fmtDate, fmtDateTime, fmtMonthDay, todayKst } from './date'

afterEach(() => {
  vi.useRealTimers()
})

describe('todayKst', () => {
  it('UTC 자정 이후 KST로는 다음날이 되는 경계를 반영한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-16T16:00:00Z'))
    expect(todayKst()).toBe('2026-07-17')
  })

  it('UTC 기준 같은 날이지만 KST 자정 전이면 이전 날짜를 반환한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-16T14:00:00Z'))
    expect(todayKst()).toBe('2026-07-16')
  })
})

describe('fmtDate', () => {
  it('formats a date-only string as that calendar day regardless of viewer timezone', () => {
    expect(fmtDate('2026-10-31')).toBe('2026. 10. 31.')
  })
})

describe('fmtDateTime', () => {
  it.each([
    ['2026-08-01T06:05:09Z', '2026. 8. 1. 오전 6:05:09'],
    ['2026-08-01T00:00:00Z', '2026. 8. 1. 오전 12:00:00'],
    ['2026-08-01T12:00:00Z', '2026. 8. 1. 오후 12:00:00'],
    ['2026-08-01T23:59:59Z', '2026. 8. 1. 오후 11:59:59'],
  ])('CLDR 버전과 무관하게 "YYYY. M. D. 오전/오후 h:mm:ss"로 쓴다: %s', (input, expected) => {
    expect(fmtDateTime(input)).toBe(expected)
  })
})

describe('fmtMonthDay', () => {
  it('formats a date-only string as that calendar day regardless of viewer timezone', () => {
    expect(fmtMonthDay('2026-10-01')).toBe('10. 1.')
  })
})
