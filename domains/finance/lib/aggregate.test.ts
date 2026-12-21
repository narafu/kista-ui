import { describe, expect, it } from 'vitest'
import {
  ASSET_L1_CATEGORY_IDS,
  isMonthClosed,
  orderedAssetCategoryIds,
} from './aggregate'

describe('orderedAssetCategoryIds', () => {
  it('응답 항목을 처음 나온 순서대로 모아 고정 L1 뒤의 루트까지 담는다', () => {
    const point = [...ASSET_L1_CATEGORY_IDS, 'user-root', 'deleted-root'].map((categoryId) => ({ categoryId, amount: 0 }))
    expect(orderedAssetCategoryIds([point, point])).toEqual([...ASSET_L1_CATEGORY_IDS, 'user-root', 'deleted-root'])
  })

  it('점마다 항목이 달라도 고정 L1 뒤에 합집합을 순서대로 낸다', () => {
    expect(orderedAssetCategoryIds([[{ categoryId: 'a' }], [{ categoryId: 'a' }, { categoryId: 'b' }]])).toEqual([...ASSET_L1_CATEGORY_IDS, 'a', 'b'])
  })

  it('응답이 비어도 고정 L1 4개는 늘 앞에 둔다', () => {
    expect(orderedAssetCategoryIds([])).toEqual(ASSET_L1_CATEGORY_IDS)
  })
})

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
