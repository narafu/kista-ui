import type { EnumMeta } from '@domains/meta/model/types'
import type { FinanceCategoryType } from '@domains/finance/model/types'

// 가계부 상단 탭(자산·수입·소비·저축)과 같은 순서 — 설정 화면의 유형 토글이 서버 메타 순서(수입·소비·저축·자산)를 따르면
// 같은 앱 안에서 유형 순서가 두 가지가 된다
const TAB_ORDER: readonly FinanceCategoryType[] = ['ASSET', 'INCOME', 'EXPENSE', 'SAVING']

/** 메타 financeCategoryTypes → SegmentedToggle 옵션(가계부 탭 순서, 모르는 유형은 뒤에 원래 순서로) */
export function categoryTypeOptions(types: readonly EnumMeta[]): { value: FinanceCategoryType; label: string }[] {
  const rank = (code: string) => {
    const i = TAB_ORDER.indexOf(code as FinanceCategoryType)
    return i === -1 ? TAB_ORDER.length : i
  }
  return [...types]
    .sort((a, b) => rank(a.code) - rank(b.code))
    .map((t) => ({ value: t.code as FinanceCategoryType, label: t.label }))
}
