'use client'

import { useCursorInfiniteQuery } from '@shared/lib/query'
import { getAccountCycleHistory, getStrategyCycleHistory } from '../api'
import { tradeKeys, type CycleHistoryKeyParams } from '../model/queryKeys'

export type DateParams = CycleHistoryKeyParams

export function useAccountCycleHistoryQuery(accountId: string, params: DateParams) {
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: tradeKeys.accountCycleHistory(accountId, params),
    fetchPage: (cursor) => getAccountCycleHistory(accountId, { ...(params ?? {}), cursor }),
    enabled: params !== null,
    staleTime: 300_000,
  })
  return { cycleHistory: items, ...rest }
}

export function useStrategyCycleHistoryQuery(strategyId: string | undefined, params: DateParams) {
  const { items, ...rest } = useCursorInfiniteQuery({
    queryKey: tradeKeys.strategyCycleHistory(strategyId!, params),
    fetchPage: (cursor) => getStrategyCycleHistory(strategyId!, { ...(params ?? {}), cursor }),
    enabled: params !== null && !!strategyId,
    staleTime: 300_000,
  })
  return { cycleHistory: items, ...rest }
}
