import { describe, expect, it } from 'vitest'
import { autoAdjustedMonth, editDateUpperBound, periodRange } from './period'

describe('periodRange', () => {
  it('연간 모드는 mm과 무관하게 그 해 1월 1일~12월 31일이다', () => {
    expect(periodRange({ month: '2026-03', mode: 'yearly' })).toEqual({ from: '2026-01-01', to: '2026-12-31' })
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
