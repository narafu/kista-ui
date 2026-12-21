import type { FinanceCategory, FinanceCategoryType } from '../model/types'

export interface CategoryIndexEntry {
  type: FinanceCategoryType
  rootId: string // L1 카테고리 id (자기 자신이면 rootId === id)
  name: string
  path: { id: string; name: string; sortOrder: number }[] // 루트부터 자기 자신까지 전체 경로(대분류→…→자기 자신) — 자산 기록 목록의 카테고리 경로 정렬에 사용. sortOrder는 각 세그먼트 자신의 값(관리자 카테고리 화면 정렬순서)
  sortOrder: number // rootId의 sortOrder — 색상·정렬에 사용 (domains/finance/lib/colors.ts)
}

export type CategoryIndex = Map<string, CategoryIndexEntry>

// 카테고리 목록(GET /categories, 활성만)에 없는 id의 표시 이름 — 집계(자산 카테고리 내역·추이·구성비, 수입·소비·저축 추이)와
// 거래 행은 삭제된 카테고리(그리고 남의 개인 카테고리를 쓴 예전 그룹 기록)도 합계에 넣어 그 id를 싣는다. UUID는 사용자에게 의미가 없다.
// 서버가 이름을 주는 곳(예산 대비·자산 기록 행)은 그 이름에 DELETED_CATEGORY_SUFFIX를 붙인다
export const DELETED_CATEGORY_LABEL = '삭제된 카테고리'
export const DELETED_CATEGORY_SUFFIX = ' (삭제됨)'

// INCOME/EXPENSE/SAVING 세 트리를 한 번에 순회해 categoryId -> {type, rootId, name} 인덱스를 만든다.
// 거래(FinanceTransactionResponse)엔 type/categoryName/rootCategoryId가 없어(kista-api 응답 스키마)
// 탭 소속·라벨·L1 그룹핑을 전부 이 인덱스로 클라이언트에서 판정해야 한다.
//
// 삭제된 카테고리를 가리키는 거래는 이 인덱스에 없다 — GET /categories가 deleted_at IS NULL만
// 반환하기 때문(kista-api FinanceCategoryJpaRepository.findSelectableByGroup). 서버는 그런 거래도 카테고리 유형으로
// `type` 필터에 넣고 집계에도 포함하므로, 행·추이는 인덱스에 없는 id를 DELETED_CATEGORY_LABEL로 그린다.
export function buildCategoryIndex(trees: Partial<Record<FinanceCategoryType, FinanceCategory[]>>): CategoryIndex {
  const index: CategoryIndex = new Map()
  for (const [type, roots] of Object.entries(trees) as [FinanceCategoryType, FinanceCategory[] | undefined][]) {
    if (!roots) continue
    for (const root of roots) {
      walk(root, root, type, index, [])
    }
  }
  return index
}

function walk(
  node: FinanceCategory,
  root: FinanceCategory,
  type: FinanceCategoryType,
  index: CategoryIndex,
  ancestors: { id: string; name: string; sortOrder: number }[],
) {
  const path = [...ancestors, { id: node.id, name: node.name, sortOrder: node.sortOrder }]
  index.set(node.id, { type, rootId: root.id, name: node.name, path, sortOrder: root.sortOrder })
  for (const child of node.children) {
    walk(child, root, type, index, path)
  }
}
