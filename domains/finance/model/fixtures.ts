import type { FinanceCategory } from '@domains/finance/model/types'

// 자산 L1 시스템 카테고리 고정 UUID → 이름. 집계 카드는 useAssetCategoryLabel이 GET /api/finance/categories?type=ASSET로 이름을 찾는다.
const ASSET_CATEGORY_NAMES: [string, string][] = [
  ['f1000000-0000-4000-8000-000000000401', '예적금'],
  ['f1000000-0000-4000-8000-000000000402', '부동산'],
  ['f1000000-0000-4000-8000-000000000403', '투자'],
  ['f1000000-0000-4000-8000-000000000404', '대출'],
]

/** `GET /api/finance/categories`(type=ASSET) 응답 — L1 4개 뒤에 extraRoots(사용자가 만든 루트 등)를 붙인다 */
export const assetCategoriesReply = (extraRoots: FinanceCategory[] = []): { items: FinanceCategory[] } => ({
  items: [
    ...ASSET_CATEGORY_NAMES.map(([id, name], sortOrder): FinanceCategory => ({ id, type: 'ASSET', name, sortOrder, system: true, children: [] })),
    ...extraRoots,
  ],
})
