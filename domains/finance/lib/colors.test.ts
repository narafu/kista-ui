import { describe, expect, it } from 'vitest'
import { ASSET_L1_CATEGORY_IDS } from './aggregate'
import { assetCategoryColor, assetClassColor } from './colors'

describe('assetCategoryColor', () => {
  it('L1 카테고리 4개에 서로 다른 색을 배정한다', () => {
    const colors = new Set(ASSET_L1_CATEGORY_IDS.map((id) => assetCategoryColor(ASSET_L1_CATEGORY_IDS, id)))
    expect(colors.size).toBe(4)
  })

  it('L1 뒤에 붙은 사용자 루트도 순서 안의 위치로 색을 받고, L1 색은 그대로다', () => {
    const ordered = [...ASSET_L1_CATEGORY_IDS, 'user-root-a', 'user-root-b']
    expect(ordered.slice(0, 4).map((id) => assetCategoryColor(ordered, id)))
      .toEqual(ASSET_L1_CATEGORY_IDS.map((id) => assetCategoryColor(ASSET_L1_CATEGORY_IDS, id)))
    const extraColors = ['user-root-a', 'user-root-b'].map((id) => assetCategoryColor(ordered, id))
    expect(extraColors).not.toContain('var(--muted-foreground)')
    expect(new Set(ordered.map((id) => assetCategoryColor(ordered, id))).size).toBe(6)
  })

  it('순서에 없는 카테고리 ID는 muted-foreground로 폴백한다', () => {
    expect(assetCategoryColor(ASSET_L1_CATEGORY_IDS, 'unknown-category-id')).toBe('var(--muted-foreground)')
  })
})

describe('assetClassColor', () => {
  it('AssetClass 6종에 서로 다른 색을 배정한다', () => {
    const colors = new Set((['CASH', 'EQUITY', 'FIXED_INCOME', 'COMMODITY', 'CRYPTO', 'REAL_ESTATE'] as const).map(assetClassColor))
    expect(colors.size).toBe(6)
  })
})
