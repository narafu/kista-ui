import { isMonthClosed } from '@domains/finance/lib/aggregate'
import type { FinanceTransaction } from '@domains/finance/model/types'

// 등록·복제의 날짜 상한(이번 달 말일)을 넘지 않게 자른다. 수정은 상한이 없다(maxDate undefined)
export function initialTransactionDate(
  initial: FinanceTransaction | undefined,
  duplicateFrom: Pick<FinanceTransaction, 'transactionDate'> | undefined,
  today: string,
  maxDate: string | undefined,
): string {
  const date = initial?.transactionDate ?? duplicateFrom?.transactionDate ?? today
  return maxDate && date > maxDate ? maxDate : date
}

// 날짜가 기록 점검 완료(마감)된 달이면 서버가 등록·수정을 409로 거부한다 — 제출 전에 막는다.
// 수정은 새 날짜뿐 아니라 원본 날짜의 달도 잠겨 있으면 거부되므로(서버 가드와 동일) 둘 다 검사한다.
export function isTransactionLocked(
  closings: Parameters<typeof isMonthClosed>[0],
  transactionDate: string,
  initial: FinanceTransaction | undefined,
): boolean {
  if (isMonthClosed(closings, transactionDate.slice(0, 7))) return true
  return initial ? isMonthClosed(closings, initial.transactionDate.slice(0, 7)) : false
}

export function isDateAfterMax(date: string, maxDate: string | undefined): boolean {
  return !!maxDate && date > maxDate
}
