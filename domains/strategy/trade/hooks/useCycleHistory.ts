'use client'

import { api } from '@shared/api/client'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { PeriodQuery } from '@shared/lib/date-range'

export type PeriodParams = (PeriodQuery & { size?: number }) | null

// 사이클 이력(커서). null이면 기간 미완성이라 조회하지 않는다. {}면 서버가 전체 기간으로 본다(from 생략 = EPOCH). 화면은 프리셋이면 항상 range를 보낸다.
// 키는 $api 경로 키 모양이라 체결·전략 종속 무효화가 닿는다
export function useAccountCycleHistoryQuery(accountId: string, params: PeriodParams) {
  const query = params ?? {}
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: ['get', '/api/accounts/{accountId}/cycle-history', { params: { path: { accountId }, query } }, 'infinite'],
    fetchPage: async (cursor) =>
      (await api.GET('/api/accounts/{accountId}/cycle-history', { params: { path: { accountId }, query: { ...query, cursor } } })).data!,
    enabled: params !== null,
  })
  return { cycleHistory: items, ...rest }
}

export function useStrategyCycleHistoryQuery(strategyId: string | undefined, params: PeriodParams) {
  const id = strategyId ?? ''
  const query = params ?? {}
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: ['get', '/api/trading-cycles/{id}/history', { params: { path: { id }, query } }, 'infinite'],
    fetchPage: async (cursor) =>
      (await api.GET('/api/trading-cycles/{id}/history', { params: { path: { id }, query: { ...query, cursor } } })).data!,
    enabled: params !== null && !!strategyId,
  })
  return { cycleHistory: items, ...rest }
}
