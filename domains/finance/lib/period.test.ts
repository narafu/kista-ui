import { describe, expect, it } from 'vitest'
import { autoAdjustedMonth, editDateUpperBound, periodRange } from './period'

describe('periodRange 연간 모드', () => {
  it('선택 연도가 올해면 1월 1일~오늘까지(YTD)를 반환한다', () => {
    expect(periodRange({ month: '2026-03', mode: 'yearly' }, '2026-08-23')).toEqual({
      from: '2026-01-01',
      to: '2026-08-23',
    })
  })

  it('선택 연도가 과거면 mm과 무관하게 1월~12월 전체를 반환한다', () => {
    expect(periodRange({ month: '2025-03', mode: 'yearly' }, '2026-08-23')).toEqual({
      from: '2025-01-01',
      to: '2025-12-31',
    })
  })
})

describe('editDateUpperBound', () => {
  it.each([
    ['내년 말일까지 받는다', '2026-08-01', '2027-12-31'],
    ['이미 그 뒤로 저장된 거래는 원래 날짜까지 받는다', '2062-01-05', '2062-01-05'],
  ])('%s', (_title, originalDate, expected) => {
    expect(editDateUpperBound('2026-12-26', originalDate)).toBe(expected)
  })
})

describe('autoAdjustedMonth', () => {
  const dates = ['2026-07-03', '2026-08-11', '2026-08-25']

  it.each([
    ['선택월에 거래가 있으면 조정하지 않는다(null)', '2026-08', dates, null],
    ['선택월에 거래가 없으면 목록 중 가장 최근 월을 반환한다', '2026-09', dates, '2026-08'],
    ['거래 목록이 비어 있으면 조정하지 않는다(null)', '2026-09', [], null],
    ['가장 최근 월이 곧 선택월이면 조정하지 않는다(null)', '2026-08', ['2026-08-01'], null],
    ['선택월보다 미래에만 거래가 있으면 그 미래 월로 이동한다', '2026-06', dates, '2026-08'],
  ])('%s', (_title, month, list, expected) => {
    expect(autoAdjustedMonth(month, list)).toBe(expected)
  })
})
