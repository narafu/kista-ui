import type { FlowType } from '@domains/finance/model/types'

// 예산 관리 라우트(/finance/budgets/[type]) 전용 — 예산 응답(FinanceBudget)에 type이 없어 경로에 싣는다.
// 슬러그는 가계부 탭 href(/finance/income 등)와 같은 소문자를 쓴다.

const SLUG_BY_TYPE: Record<FlowType, string> = { INCOME: 'income', EXPENSE: 'expense', SAVING: 'saving' }

export function flowTypeSlug(type: FlowType): string {
  return SLUG_BY_TYPE[type]
}

export function flowTypeFromSlug(slug: string): FlowType | null {
  const entry = Object.entries(SLUG_BY_TYPE).find(([, s]) => s === slug)
  return entry ? (entry[0] as FlowType) : null
}

export function budgetListHref(type: FlowType): string {
  return `/finance/budgets/${flowTypeSlug(type)}`
}
