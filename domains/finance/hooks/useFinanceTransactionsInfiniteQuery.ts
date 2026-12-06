'use client'

import { api } from '@shared/api/client'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { FinanceCategoryType } from '../model/types'

// 거래 목록 조회 조건(서버 필터·정렬). size는 키에 넣지 않는다(페이지 크기일 뿐 결과 집합이 같다).
export interface TransactionListParams {
  from?: string
  to?: string
  type?: FinanceCategoryType
  // 서버가 이 카테고리의 하위 트리까지 포함해 거른다
  categoryId?: string
  memo?: string
  // `${key},${dir}` — key: transactionDate|category|memo|amount, dir: asc|desc. 커서는 같은 sort에서만 유효(다르면 400)
  sort?: string
}

// 거래 목록(커서 페이지형). 필터·정렬은 전부 서버 파라미터다 — 조건이 바뀌면 새 키로 첫 페이지부터 받는다.
// 공용 훅이 placeholder 동안 hasNextPage를 끄고 "더 보기" 실패 안내를 유지한다.
// 키는 $api 경로 키 모양이라 전역 무효화(/api/finance)가 닿는다. 최신 거래일 조회(size·sort 고정)와 init이 달라 겹치지 않는다
export function useFinanceTransactionsInfiniteQuery(params: TransactionListParams, { enabled = true }: { enabled?: boolean } = {}) {
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: ['get', '/api/finance/transactions', { params: { query: params } }, 'infinite'],
    fetchPage: async (cursor) =>
      (await api.GET('/api/finance/transactions', { params: { query: { ...params, cursor } } })).data!,
    enabled,
  })
  return { transactions: items, ...rest }
}
