import { describe, expect, it } from 'vitest'
import { calendarWindow } from './calendarWindow'

describe('calendarWindow', () => {
  it.each([
    ['한 달 안', '2026-07-12', '2026-07-05', '2026-07-25', [{ year: 2026, month: 7 }]],
    ['해가 바뀜', '2026-12-20', '2026-12-13', '2027-01-02', [{ year: 2026, month: 12 }, { year: 2027, month: 1 }]],
    ['지난주·다음 주가 다른 달', '2026-02-01', '2026-01-25', '2026-02-14', [{ year: 2026, month: 1 }, { year: 2026, month: 2 }]],
  ])('%s', (_, weekStart, from, to, months) => {
    expect(calendarWindow(weekStart)).toEqual({ from, to, months })
  })
})
