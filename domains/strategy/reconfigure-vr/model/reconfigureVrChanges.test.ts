import { describe, expect, it } from 'vitest'
import { changedVrFields, describeVrChanges } from './reconfigureVrChanges'

describe('describeVrChanges', () => {
  it('바뀐 값만 입력 화면 이름·단위로 전후를 적는다', () => {
    expect(describeVrChanges(
      { bandWidth: 15, intervalWeeks: 2, recurringAmount: 0, initialPoolLimitRate: 0.75 },
      { bandWidth: 20, intervalWeeks: 2, recurringAmount: -100, initialPoolLimitRate: 0.5 },
    )).toEqual(['밴드 폭 15% → 20%', '적립금/인출금 $0.00 → -$100.00', '초기 Pool 한도 75% → 50%'])
  })

  it('비운 칸은 현재 값을 이어받아 바뀌지 않는다', () => {
    expect(describeVrChanges({ bandWidth: 15, gMax: 20 }, { bandWidth: 15 })).toEqual([])
  })
})

describe('changedVrFields', () => {
  it('값이 달라진 칸만 남긴다 — 0으로 바꾼 것도 변경이다', () => {
    expect(changedVrFields({ bandWidth: 15, recurringAmount: 100, gMax: 20 }, { bandWidth: 15, recurringAmount: 0, gMax: undefined })).toEqual({ recurringAmount: 0 })
  })
})
