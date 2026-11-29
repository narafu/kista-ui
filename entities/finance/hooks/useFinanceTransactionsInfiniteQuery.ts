'use client'

import { useCursorInfiniteQuery } from '@shared/lib/query'
import { listFinanceTransactions } from '../api'
import { financeKeys, type TransactionListKeyParams } from '../model/queryKeys'

// 거래 목록(커서 페이지형). 필터·정렬은 전부 서버 파라미터다 — 커서는 같은 sort에서만 유효하므로(다르면 400)
// 조건이 바뀌면 새 키로 첫 페이지부터 받는다. 공용 훅이 placeholder 동안 hasNextPage를 끈다.
export function useFinanceTransactionsInfiniteQuery(params: TransactionListKeyParams, { enabled = true }: { enabled?: boolean } = {}) {
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: financeKeys.transactions(params),
    fetchPage: (cursor) => listFinanceTransactions({ ...params, cursor }),
    enabled,
  })
  return { transactions: items, ...rest }
}
