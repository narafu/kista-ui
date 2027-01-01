import { fmtYearMonthKo } from '@shared/lib/format/date'
import type { FinanceBudget } from '../model/types'

// 등록 폼이 월 단위로 고르므로 적용 기간도 월로 보인다("2026년 1월부터", "2026년 1월 ~ 2026년 3월")
export function budgetPeriodText({ applyStartDate, applyEndDate }: FinanceBudget): string {
  const start = fmtYearMonthKo(applyStartDate.slice(0, 7))
  if (!applyEndDate) return `${start}부터`
  const end = fmtYearMonthKo(applyEndDate.slice(0, 7))
  return start === end ? start : `${start} ~ ${end}`
}
