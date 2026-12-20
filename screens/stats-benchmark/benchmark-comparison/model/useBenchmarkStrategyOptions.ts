'use client'

import { useMemo } from 'react'
import { $api } from '@shared/api/client'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import type { Account } from '@domains/account/model/types'
import type { Strategy } from '@domains/strategy/model/types'

export interface StrategyChoices {
  strategies: Strategy[]
  accountsById: Map<string, Account>
  // 드롭다운 placeholder는 전략·계좌 두 쿼리 중 어느 쪽이 로딩·실패 중이어도 그 상태를 반영한다
  status: { isLoading: boolean; isError: boolean }
  // 목록이 확정됐을 때만 id 목록, 아니면 undefined — 사라진 전략 선택을 전체로 되돌리는 판단에 쓴다
  knownIds: string[] | undefined
}

// 전략+계좌 조합 옵션을 계산한다. 두 자산 탭 모두 전략 드롭다운이 항상 노출되므로
// enabled(패널 전체 활성 여부)로만 게이팅한다 — 탭별 조건부 로딩 없음
export function useBenchmarkStrategyOptions(enabled: boolean): StrategyChoices {
  const strategiesQuery = $api.useQuery('get', '/api/trading-cycles', undefined, { enabled })
  const accountsQuery = useAccountsQuery({ enabled })
  const accountsById = useMemo(
    () => new Map(accountsQuery.data?.map((account) => [account.id, account]) ?? []),
    [accountsQuery.data],
  )
  // 계좌 목록까지 로딩 완료되어야 모의계좌 필터링 결과가 확정된다 — 그 전에는 목록을 비워 둔다
  // (그렇지 않으면 계좌 쿼리가 늦게 끝나는 동안 모의계좌 전략이 잠깐 노출·선택될 수 있다)
  const allStrategies = strategiesQuery.data?.items
  const hasStrategyList = allStrategies != null && accountsQuery.data != null
  // 모의계좌는 실제 투자 성과가 아니라 벤치마크 비교 대상에서 제외한다
  const strategies = useMemo(
    () => (hasStrategyList ? allStrategies.filter((strategy) => accountsById.get(strategy.accountId)?.broker !== 'MOCK') : []),
    [hasStrategyList, allStrategies, accountsById],
  )
  const knownIds = useMemo(() => (hasStrategyList ? strategies.map((strategy) => strategy.id) : undefined), [hasStrategyList, strategies])

  return {
    strategies,
    accountsById,
    status: {
      isLoading: strategiesQuery.isLoading || accountsQuery.isLoading,
      isError: strategiesQuery.isError || accountsQuery.isError,
    },
    knownIds,
  }
}
