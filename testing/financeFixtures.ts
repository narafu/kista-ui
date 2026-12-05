// 자산 L1 시스템 카테고리 고정 UUID → 이름. 훅(useAssetCategoryLabel)을 mock하는 위젯 테스트가 공유한다.
const ASSET_CATEGORY_LABELS: Record<string, string> = {
  'f1000000-0000-4000-8000-000000000401': '예적금',
  'f1000000-0000-4000-8000-000000000402': '부동산',
  'f1000000-0000-4000-8000-000000000403': '투자',
  'f1000000-0000-4000-8000-000000000404': '대출',
}

export const assetCategoryLabel = (id: string): string => ASSET_CATEGORY_LABELS[id] ?? id
