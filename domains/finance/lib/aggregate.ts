import type { AssetClass, MonthlyClosing } from '../model/types'

// finance_categories 자산(ASSET) L1은 고정 UUID 시스템 시드다(kista-api V13 시드값과 동일, 수정·삭제 불가).
// 구 AssetCategory enum(INVESTMENT/SAVINGS/LOAN/REAL_ESTATE)의 후계 — 같은 순서를 유지해 정렬·색상
// 인덱스가 그대로 이어지게 한다.
export const SYSTEM_INVESTMENT_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000403'
export const SYSTEM_SAVINGS_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000401'
export const SYSTEM_LOAN_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000404'
export const SYSTEM_REAL_ESTATE_CATEGORY_ID = 'f1000000-0000-4000-8000-000000000402'

export const ASSET_L1_CATEGORY_IDS = [
  SYSTEM_INVESTMENT_CATEGORY_ID,
  SYSTEM_SAVINGS_CATEGORY_ID,
  SYSTEM_LOAN_CATEGORY_ID,
  SYSTEM_REAL_ESTATE_CATEGORY_ID,
]

// 자산 카테고리 집계(요약 categoryBreakdown·추이 byCategory·구성비 CATEGORY)의 루트 순서 — 고정 L1 4개 뒤에 응답 항목을
// 처음 나온 순서대로 붙인다. 서버가 고정 L1 4개 뒤에 그 밖의 루트(사용자가 만든 자산 루트·관리자가 더한 시스템 루트·기록이
// 가리키는 삭제된 루트)를 sortOrder·이름 순으로 붙여 모든 점·열에 같은 순서로 싣는다. 고정 목록만으로 그리면 그 밖의 루트가
// 빠져 합계·구성비가 맞지 않는다 — 색(assetCategoryColor)도 이 순서의 위치로 매겨 카드끼리 같은 색이 된다.
export function orderedAssetCategoryIds(groups: readonly (readonly { categoryId: string }[])[]): string[] {
  const ids = new Set<string>(ASSET_L1_CATEGORY_IDS)
  for (const group of groups) {
    for (const entry of group) ids.add(entry.categoryId)
  }
  return [...ids]
}

// AssetClass는 서버 enum(닫힌 6값)이라 구 KNOWN_ASSET_CLASSES의 "미등록 값은 뒤에 이어붙이기" 방어가 불필요하다.
export const ASSET_CLASS_ORDER: AssetClass[] = ['CASH', 'EQUITY', 'FIXED_INCOME', 'COMMODITY', 'CRYPTO', 'REAL_ESTATE']

// 운용전략 필드는 L1이 '투자'일 때만 의미가 있다 — 문자열 비교 대신 이 함수를 통해서만 판정한다.
export function isInvestmentCategoryId(categoryId: string | undefined): boolean {
  return categoryId === SYSTEM_INVESTMENT_CATEGORY_ID
}

// 해당 월(YYYY-MM)이 마감(기록 점검 완료)됐는지. 마감된 달은 재무 기록 등록·수정·삭제·공유가 잠긴다.
// 마감 목록은 서버가 내 개인 마감 ∪ 현재 그룹 마감을 월마다 한 행으로 합쳐 주므로(하나라도 완료면 완료) 월로만 찾는다.
export function isMonthClosed(closings: MonthlyClosing[], month: string): boolean {
  return closings.find((closing) => closing.month === month)?.completed ?? false
}
