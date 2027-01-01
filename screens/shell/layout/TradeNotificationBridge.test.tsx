import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { TradeNotificationBridge } from './TradeNotificationBridge'

vi.mock('sonner', () => ({
  toast: { custom: vi.fn() },
}))

// vitest.setup.ts의 MockEventSource 참조
declare const EventSource: {
  instances: Array<{ emit: (type: string, data: string) => void; onopen: ((e: Event) => void) | null; onerror: ((e: Event) => void) | null }>
}

const INVALIDATED: QueryKey[] = [
  // $api 경로 키 — [method, 템플릿 경로, init], 커서 목록은 끝에 'infinite'
  ['get', '/api/accounts/{accountId}/cycle-history', { params: { path: { accountId: 'a1' }, query: { size: 20 } } }, 'infinite'],
  ['get', '/api/trading-cycles/{id}/history', { params: { path: { id: 's1' }, query: {} } }, 'infinite'],
  ['get', '/api/accounts/{accountId}/ledger-totals', { params: { path: { accountId: 'a1' } } }],
  ['get', '/api/daily-trades', { params: { query: { from: '2026-01-01', to: '2026-01-31' } } }],
  ['get', '/api/accounts/{accountId}/portfolio', { params: { path: { accountId: 'a1' } } }],
  ['get', '/api/trading-cycles'],
  ['get', '/api/trading-cycles', { params: { query: { includeArchived: true } } }],
  ['get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: 'a1' } } }],
  ['get', '/api/trading-cycles/{id}', { params: { path: { id: 's1' } } }],
  ['get', '/api/trading-cycles/{id}/dca-executions', { params: { path: { id: 's1' }, query: { size: 20 } } }, 'infinite'],
  ['get', '/api/trading-cycles/{id}/preview', { params: { path: { id: 's1' } } }],
  ['get', '/api/trading-cycles/{id}/orders', { params: { path: { id: 's1' }, query: { from: '2026-01-01', to: '2026-01-31', size: 20 } } }, 'infinite'],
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
  // 전략 폼 서버 검증(POST 키) — 입력이 바뀔 때마다 다시 부른다
  ['post', '/api/accounts/{accountId}/trading-cycle-validations', { params: { path: { accountId: 'a1' } } }, '{}'],
  // 시드 미리보기 — 입력 중인 폼의 값
  ['get', '/api/accounts/{accountId}/strategy-seed-preview', { params: { path: { accountId: 'a1' }, query: { type: 'DCA', ticker: 'QLD' } } }],
  // 시세는 체결로 바뀌지 않는다
  ['get', '/api/accounts/{accountId}/prices', { params: { path: { accountId: 'a1' }, query: { tickers: ['TQQQ'] } } }],
  // 계좌 메타(이름·증권사)는 체결과 무관
  ['get', '/api/accounts'],
  ['get', '/api/accounts/{id}', { params: { path: { id: 'a1' } } }],
]

describe('TradeNotificationBridge', () => {
  it('trade 이벤트 수신 시 체결 관련 키만 무효화하고 stats 시장·참조 키는 남긴다', () => {
    vi.useFakeTimers()
    EventSource.instances = []
    const client = new QueryClient()
    for (const key of [...INVALIDATED, ...PRESERVED]) client.setQueryData(key, {})
    render(
      <QueryClientProvider client={client}>
        <TradeNotificationBridge />
      </QueryClientProvider>,
    )

    EventSource.instances[0].emit('trade', JSON.stringify({ kind: 'BUY', ticker: 'TQQQ', time: 't', accountNickname: '계좌1' }))
    vi.advanceTimersByTime(800) // 몰려 오는 체결을 모으는 시간
    vi.useRealTimers()

    for (const key of INVALIDATED) expect(client.getQueryState(key)?.isInvalidated, JSON.stringify(key)).toBe(true)
    for (const key of PRESERVED) expect(client.getQueryState(key)?.isInvalidated, JSON.stringify(key)).toBe(false)
  })

  it('끊겼다 다시 연결되면 체결 관련 키를 같은 목록으로 무효화한다', () => {
    vi.useFakeTimers()
    EventSource.instances = []
    const client = new QueryClient()
    for (const key of [...INVALIDATED, ...PRESERVED]) client.setQueryData(key, {})
    render(
      <QueryClientProvider client={client}>
        <TradeNotificationBridge />
      </QueryClientProvider>,
    )

    EventSource.instances[0].onopen?.(new Event('open')) // 첫 연결 — 무효화 없음
    expect(client.getQueryState(INVALIDATED[0])?.isInvalidated).toBe(false)
    EventSource.instances[0].onerror?.(new Event('error'))
    vi.advanceTimersByTime(1_000)
    EventSource.instances[1].onopen?.(new Event('open'))
    vi.advanceTimersByTime(1_000)
    vi.useRealTimers()

    for (const key of INVALIDATED) expect(client.getQueryState(key)?.isInvalidated, JSON.stringify(key)).toBe(true)
    for (const key of PRESERVED) expect(client.getQueryState(key)?.isInvalidated, JSON.stringify(key)).toBe(false)
  })
})
