import { describe, expect, it } from 'vitest'
import { cycleRestartBadgeClass, cycleRestartLabel } from './badges'

describe('사이클 재시작 배지', () => {
  it('자동 시작이면 재투자 비율, 아니면 연속 안 함을 보인다', () => {
    expect(cycleRestartLabel({ cycleAutoStart: true, cycleReinvestPercent: 50 })).toBe('재투자 50%')
    expect(cycleRestartLabel({ cycleAutoStart: true, cycleReinvestPercent: 0 })).toBe('재투자 0%')
    expect(cycleRestartLabel({ cycleAutoStart: false, cycleReinvestPercent: 100 })).toBe('연속 안 함')
  })

  it('연속 안 함·0%·그 외 비율을 다른 색으로 구분한다', () => {
    const off = cycleRestartBadgeClass({ cycleAutoStart: false, cycleReinvestPercent: 100 })
    const zero = cycleRestartBadgeClass({ cycleAutoStart: true, cycleReinvestPercent: 0 })
    const half = cycleRestartBadgeClass({ cycleAutoStart: true, cycleReinvestPercent: 50 })
    expect(new Set([off, zero, half]).size).toBe(3)
    expect(cycleRestartBadgeClass({ cycleAutoStart: true, cycleReinvestPercent: 100 })).toBe(half)
  })
})
