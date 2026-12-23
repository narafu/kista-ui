import { describe, expect, it } from 'vitest'
import {
  customRangeError,
  fromMonthInput,
  toMonthEnd,
  subtractMonths,
  toMonthInput,
} from './benchmarkPeriods'

describe('toMonthInput', () => {
  it('날짜 문자열에서 연-월만 잘라낸다', () => {
    expect(toMonthInput('2026-07-17')).toBe('2026-07')
  })
})

describe('fromMonthInput', () => {
  it('연-월 문자열에 1일을 붙인다', () => {
    expect(fromMonthInput('2026-07')).toBe('2026-07-01')
  })
})

describe('subtractMonths', () => {
  it('같은 해 안에서 개월을 뺀다', () => {
    expect(subtractMonths('2026-07-17', 3)).toBe('2026-04-17')
  })

  it('연도 경계를 넘어 개월을 뺀다', () => {
    expect(subtractMonths('2026-07-17', 12)).toBe('2025-07-17')
    expect(subtractMonths('2026-01-15', 1)).toBe('2025-12-15')
  })

  it('윤년 2월 29일에서 연도를 빼면 다음 해 2월 말일로 클램프한다', () => {
    expect(subtractMonths('2024-02-29', 12)).toBe('2023-02-28')
  })

  it('일수가 더 적은 달로 이동하면 해당 달의 말일로 클램프한다', () => {
    // 2026년은 평년 — 2월은 28일까지
    expect(subtractMonths('2026-03-31', 1)).toBe('2026-02-28')
  })

  it('윤년 2월로 이동하면 29일까지 허용한다', () => {
    expect(subtractMonths('2024-03-31', 1)).toBe('2024-02-29')
  })
})

describe('toMonthEnd', () => {
  it('종료월의 말일을 반환한다(윤년 포함)', () => {
    expect(toMonthEnd('2026-06', '2026-07-17')).toBe('2026-06-30')
    expect(toMonthEnd('2024-02', '2026-07-17')).toBe('2024-02-29')
  })

  it('진행 중인 달은 max(오늘)를 넘기지 않는다', () => {
    expect(toMonthEnd('2026-07', '2026-07-17')).toBe('2026-07-17')
  })
})

describe('customRangeError', () => {
  it.each([
    [{ from: '2026-01-02', to: '2026-01-02' }, null],
    [{ from: '', to: '2026-01-02' }, '시작일과 종료일을 모두 입력하세요.'],
    [{ from: '2026-01-03', to: '2026-01-02' }, '시작일은 종료일보다 늦을 수 없습니다.'],
    [{ from: '2026-01-03', to: '2026-07-18' }, '종료일은 오늘보다 늦을 수 없습니다.'],
  ])('%o → %s', (range, message) => {
    expect(customRangeError(range, '2026-07-17')).toBe(message)
  })
})
