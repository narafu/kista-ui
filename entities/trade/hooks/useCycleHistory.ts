'use client'

import { api } from '@shared/api/client'
import { useCursorInfiniteQuery } from '@shared/lib/query'

export type DateParams = { from?: string; to?: string; size?: number } | null

// 사이클 이력(커서). null이면 기간 미완성이라 조회하지 않는다. {}면 서버 기본값 30d.
// 키는 $api 경로 키 모양이라 체결·전략 종속 무효화가 닿는다
export function useAccountCycleHistoryQuery(accountId: string, params: DateParams) {
  const query = params ?? {}
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: ['get', '/api/accounts/{accountId}/cycle-history', { params: { path: { accountId }, query } }, 'infinite'],
    fetchPage: async (cursor) =>
      (await api.GET('/api/accounts/{accountId}/cycle-history', { params: { path: { accountId }, query: { ...query, cursor } } })).data!,
    enabled: params !== null,
  })
  return { cycleHistory: items, ...rest }
}

export function useStrategyCycleHistoryQuery(strategyId: string | undefined, params: DateParams) {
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
