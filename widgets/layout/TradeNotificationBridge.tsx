'use client'

import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { orderKeys } from '@entities/order'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { strategyKeys } from '@entities/strategy'
import { TradeNotificationProvider, tradeKeys } from '@entities/trade'

// 체결로 값이 바뀌는 조회 키. tradeKeys.all은 계좌 포트폴리오(예수금·평가금)를, strategy list·detail은 currentRound·currentHoldings를, dca-executions는 회차 주문 체결 상태를 포함한다.
// strategy lists는 details보다 먼저 무효화해야 한다 — detail queryFn이 목록 캐시를 거치므로 순서가 바뀌면 갱신 전 목록을 재사용한다.
// strategy validation(전략 폼 서버 검증)은 입력이 바뀔 때마다 다시 부르므로 체결로 무효화하지 않는다.
// stats는 $api 경로 키라 아래 경로 목록으로 무효화한다(옛 키와 두 방식이 함께 산다).
// housing-comparison은 내 투자 수익률을 포함해 대상이고, stats의 housing·etf 시장 시계열과 regions 같은 외부 참조 데이터는 체결과 무관해 제외한다
export const TRADE_DEPENDENT_KEYS = [
  tradeKeys.all,
  strategyKeys.lists(),
  strategyKeys.details(),
  strategyKeys.dcaExecutionsAll(),
  orderKeys.all,
] as const

// 접두 — 그 경로 아래 쿼리 전부(통화·기간·필터별 키)
const TRADE_DEPENDENT_STATS_PATHS = ['/api/stats/summary', '/api/stats/equity-curve', '/api/stats/cycles']
// 정확 경로 — 하위 경로(…/series·index-series·etf-series·regions)는 시장 데이터라 딸려오지 않게 한다
const TRADE_DEPENDENT_STATS_EXACT_PATHS = ['/api/stats/housing-benchmark']

function invalidateTradeDependents(queryClient: QueryClient) {
  return Promise.all([
    ...TRADE_DEPENDENT_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey }).catch(() => null)),
    invalidateApiPaths(queryClient, TRADE_DEPENDENT_STATS_PATHS).catch(() => null),
    invalidateApiPaths(queryClient, TRADE_DEPENDENT_STATS_EXACT_PATHS, { exact: true }).catch(() => null),
  ])
}

export function TradeNotificationBridge() {
  const queryClient = useQueryClient()
  return <TradeNotificationProvider onTrade={() => void invalidateTradeDependents(queryClient)} />
}
