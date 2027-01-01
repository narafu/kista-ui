'use client'

import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { TradeNotificationProvider } from '@domains/strategy/trade/providers/TradeNotificationProvider'

// 체결로 값이 바뀌는 조회(경로 접두 — 그 경로 아래 쿼리 전부). /api/trading-cycles는 전략 목록·단건·주문 미리보기·주문·사이클 이력·DCA 실행 이력,
// 계좌 아래는 계좌별 전략 목록·사이클 이력·포트폴리오(예수금·평가금)·원장 합산(시드 여유 계산)이다.
// 제외: 전략 폼 서버 검증(POST라 GET 접두에 닿지 않는다), 시드 미리보기·시세·계좌 목록·단건(체결 무효화 대상이 아니다),
// stats의 housing·etf 시장 시계열과 regions(외부 참조 데이터)
const TRADE_DEPENDENT_PATHS = [
  '/api/trading-cycles',
  '/api/accounts/{accountId}/trading-cycles',
  '/api/accounts/{accountId}/cycle-history',
  '/api/accounts/{accountId}/portfolio',
  '/api/accounts/{accountId}/ledger-totals',
  '/api/daily-trades',
  '/api/stats/summary',
  '/api/stats/equity-curve',
  '/api/stats/cycles',
]
// 정확 경로 — housing-comparison은 내 투자 수익률을 포함해 대상이고, 하위 경로(…/series·index-series·etf-series·regions)는 시장 데이터라 딸려오지 않게 한다
const TRADE_DEPENDENT_EXACT_PATHS = ['/api/stats/housing-benchmark']

function invalidateTradeDependents(queryClient: QueryClient) {
  return Promise.all([
    invalidateApiPaths(queryClient, TRADE_DEPENDENT_PATHS).catch(() => null),
    invalidateApiPaths(queryClient, TRADE_DEPENDENT_EXACT_PATHS, { exact: true }).catch(() => null),
  ])
}

export function TradeNotificationBridge() {
  const queryClient = useQueryClient()
  // 끊겼다 다시 연결되면 그사이 놓친 체결을 같은 목록으로 메운다(지침서 11의 2절 — 표를 새로 만들지 않는다)
  const invalidate = () => void invalidateTradeDependents(queryClient)
  return <TradeNotificationProvider onTrades={invalidate} onResync={invalidate} />
}
