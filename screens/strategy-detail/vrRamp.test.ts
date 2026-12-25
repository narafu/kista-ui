import { describe, expect, it } from 'vitest'
import { vrSummary } from '@domains/strategy/model/fixtures'
import { rolloverIn, vrRampNotice } from './vrRamp'

describe('rolloverIn', () => {
  it.each([
    ['2026-12-26', '2026-12-12', '2주 후'],
    ['2026-12-26', '2026-12-23', '3일 후'],
    ['2026-12-26', '2026-12-26', '다음 사이클'],
    ['2026-12-26', '2026-12-28', '다음 사이클'],
  ])('%s (오늘 %s) → %s', (rollover, today, expected) => {
    expect(rolloverIn(rollover, today)).toBe(expected)
  })
})

describe('vrRampNotice', () => {
  const base = { nextRolloverDate: '2026-12-26', gradient: 11, poolLimitRate: 0.7 }

  it('다음 사이클에 바뀔 변화량을 남은 기간과 함께 알린다', () => {
    expect(vrRampNotice(vrSummary({ ...base, nextGradient: 12, nextPoolLimitRate: 0.65 }), '2026-12-12'))
      .toEqual({ gradient: '2주 후 +1', poolLimitRate: '2주 후 -5%' })
  })

  it.each([
    ['변화 없음·예정값 없음', { ...base, nextGradient: 11, nextPoolLimitRate: null }],
    ['롤오버 날짜 없음', { ...base, nextRolloverDate: null, nextGradient: 12 }],
  ])('%s이면 알리지 않는다', (_name, over) => {
    const notice = vrRampNotice(vrSummary(over), '2026-12-12')
    expect(notice.gradient).toBeUndefined()
    expect(notice.poolLimitRate).toBeUndefined()
  })
})
