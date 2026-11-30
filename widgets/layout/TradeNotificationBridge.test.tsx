import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { orderKeys } from '@entities/order'
import { strategyKeys } from '@entities/strategy'
import { accountKeys } from '@entities/account'
import { tradeKeys } from '@entities/trade'
import { TRADE_DEPENDENT_KEYS, TradeNotificationBridge } from './TradeNotificationBridge'

vi.mock('sonner', () => ({
  toast: { custom: vi.fn() },
}))

// vitest.setup.ts의 MockEventSource 참조
declare const EventSource: {
  instances: Array<{ emit: (type: string, data: string) => void }>
}

const INVALIDATED: QueryKey[] = [
  tradeKeys.accountCycleHistory('a1', { size: 20 }),
  tradeKeys.strategyCycleHistory('s1', null),
  tradeKeys.dailyRange(['a2', 'a1'], '2026-01-01', '2026-01-31'),
  tradeKeys.portfolio('a1'),
  strategyKeys.listAll(),
  strategyKeys.listByAccount('a1'),
  strategyKeys.detail('s1'),
  strategyKeys.dcaExecutions('s1', { size: 20 }),
  orderKeys.preview('s1'),
  orderKeys.history('s1', { from: '2026-01-01', to: '2026-01-31', size: 20 }),
  // stats는 $api 경로 키 — [method, 템플릿 경로, init]
  ['get', '/api/stats/summary', { params: { query: { currency: 'USD' } } }],
  ['get', '/api/stats/equity-curve', { params: { query: { from: '2026-01-01', to: '2026-02-01', type: 'INFINITE', currency: 'USD' } } }],
  ['get', '/api/stats/cycles', { params: { query: { accountId: 'a1', size: 20 } } }, 'infinite'],
  ['get', '/api/stats/housing-benchmark', { params: { query: { scope: 'PORTFOLIO', benchmarkType: 'HOUSING', regionCode: '11' } } }],
  ['get', '/api/stats/housing-benchmark', { params: { query: { scope: 'STRATEGY', strategyId: 's1', benchmarkType: 'ETF', symbol: 'SPY' } } }],
]

const PRESERVED: QueryKey[] = [
  ['get', '/api/stats/housing-benchmark/series', { params: { query: { from: '2026-01-01', to: '2026-02-01', regionCode: '11' } } }],
  ['get', '/api/stats/housing-benchmark/index-series'],
  ['get', '/api/stats/housing-benchmark/etf-series', { params: { query: { symbol: 'SPY' } } }],
  ['get', '/api/stats/housing-benchmark/regions'],
  // 계좌 메타(이름·증권사)는 체결과 무관
  strategyKeys.validation('create:a1', '{}'),
  accountKeys.list(),
]

describe('TradeNotificationBridge', () => {
  it('trade 이벤트 수신 시 체결 관련 키만 무효화하고 stats 시장·참조 키는 남긴다', () => {
    EventSource.instances = []
    const client = new QueryClient()
    for (const key of [...INVALIDATED, ...PRESERVED]) client.setQueryData(key, {})
    render(
      <QueryClientProvider client={client}>
        <TradeNotificationBridge />
      </QueryClientProvider>,
    )

    EventSource.instances[0].emit('trade', JSON.stringify({ kind: 'BUY', ticker: 'TQQQ', time: 't', accountNickname: '계좌1' }))

    for (const key of INVALIDATED) expect(client.getQueryState(key)?.isInvalidated, JSON.stringify(key)).toBe(true)
    for (const key of PRESERVED) expect(client.getQueryState(key)?.isInvalidated, JSON.stringify(key)).toBe(false)
  })

  it('strategy lists를 details보다 먼저 무효화한다 (detail은 목록 캐시를 거쳐 조회)', () => {
    const keys = TRADE_DEPENDENT_KEYS.map((key) => JSON.stringify(key))
    expect(keys.indexOf(JSON.stringify(strategyKeys.lists()))).toBeLessThan(keys.indexOf(JSON.stringify(strategyKeys.details())))
  })
})
