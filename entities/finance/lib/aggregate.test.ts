import { describe, expect, it } from 'vitest'
import {
  isMonthClosed,
} from './aggregate'

describe('isMonthClosed', () => {
  it('completed=true 레코드가 있으면 true', () => {
    expect(isMonthClosed([{ month: '2026-08', completed: true }], '2026-08')).toBe(true)
  })

  it('completed=false 레코드면 false', () => {
    expect(isMonthClosed([{ month: '2026-08', completed: false }], '2026-08')).toBe(false)
  })

  it('해당 월 레코드가 없으면 false', () => {
    expect(isMonthClosed([{ month: '2026-07', completed: true }], '2026-08')).toBe(false)
  })

  it('groupId가 있어도 월로만 판정한다', () => {
    expect(isMonthClosed([{ month: '2026-08', completed: true, groupId: 'g1' }], '2026-08')).toBe(true)
  })
})
