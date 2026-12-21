import { getCategoryPath } from '@domains/finance/lib/categoryTree'
import type { FinanceCategory, FinanceCategoryRequest, FinanceCategoryType } from '@domains/finance/model/types'

// Base UI Select는 빈 문자열 value를 허용하지 않는다 — AssetForm의 NO_ACCOUNT_VALUE와 동일한 센티널 패턴.
export const NO_PARENT_VALUE = 'NONE'

export const initialCategoryName = (category: FinanceCategory | null) => category?.name ?? ''
export const initialSortOrder = (category: FinanceCategory | null) => String(category?.sortOrder ?? 1)

// 하위 카테고리는 부모와 같은 장부에만 만든다(kista-api FinanceCategory.canParent, 어기면 400):
// 그룹 부모 → 그 그룹 하위(공유 켜짐 고정), 개인 부모 → 본인 개인 하위(공유 불가), 시스템 부모·최상위 → 어느 쪽이든.
export type ParentLedger = 'none' | 'system' | 'group' | 'personal'

export function parentLedgerOf(l1Categories: FinanceCategory[], parentId: string): ParentLedger {
  if (parentId === NO_PARENT_VALUE) return 'none'
  const parent = getCategoryPath(l1Categories, parentId).at(-1)
  if (!parent) return 'none'
  if (parent.system) return 'system'
  return parent.groupId ? 'group' : 'personal'
}

export function buildCategoryPayload(
  mode: 'create' | 'edit',
  category: FinanceCategory | null,
  parentId: string,
  type: FinanceCategoryType,
  name: string,
  sortOrder: string,
  // 시스템 카테고리는 0부터, 그룹 카테고리는 1부터 허용한다
  minSortOrder = 1,
): FinanceCategoryRequest {
  // PUT은 parentId/type을 서버가 무시하지만 요청 스키마상 필수라 기존 값을 그대로 실어 보낸다.
  const createParentId = parentId === NO_PARENT_VALUE ? undefined : parentId
  return {
    parentId: mode === 'edit' ? category?.parentId : createParentId,
    type,
    name: name.trim(),
    sortOrder: Math.max(minSortOrder, Math.trunc(Number(sortOrder)) || minSortOrder),
  }
}
