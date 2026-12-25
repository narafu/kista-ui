'use client'

import { api } from '@shared/api/client'
import type { paths } from '@shared/lib/api-types'
import type { PeriodQuery } from '@shared/lib/date-range'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'

export interface StrategyOrdersParams extends PeriodQuery {
  direction?: string
  orderType?: string
  status?: string
  hasFill?: boolean // true면 체결 수량이 있는 주문만 — 부분 체결, 일부 체결 뒤 취소 포함
  size?: number
}

type OrdersQuery = NonNullable<paths['/api/trading-cycles/{id}/orders']['get']['parameters']['query']>

// 전략 주문 내역(커서). 정렬은 서버 고정(trade_date DESC, id DESC). 키는 $api 경로 키 모양이라 체결·전략 종속 무효화가 닿는다
export function useStrategyOrdersQuery(strategyId: string, params: StrategyOrdersParams, options?: { enabled?: boolean }) {
  const query = params as OrdersQuery
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/trading-cycles/{id}/orders', { params: { path: { id: strategyId }, query } }, 'infinite'],
    fetchPage: async (cursor) =>
      (await api.GET('/api/trading-cycles/{id}/orders', { params: { path: { id: strategyId }, query: { ...query, cursor } } })).data!,
    enabled: options?.enabled !== false,
  })
}
