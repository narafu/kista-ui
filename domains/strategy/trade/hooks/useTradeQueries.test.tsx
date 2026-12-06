import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import { useAccountCycleHistoryQuery, useStrategyCycleHistoryQuery } from './useCycleHistory'
import { useDailyTradesRangeQuery } from './useDailyTradesRangeQuery'

function setup() {
  const client = createQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return { client, wrapper }
}

const from = new Date('2026-07-01T00:00:00')
const to = new Date('2026-07-07T00:00:00')

describe('useDailyTradesRangeQuery', () => {
  it('기간을 쿼리로 보내고 byDate 행을 날짜 키 Map으로 바꾼다', async () => {
    const day1 = { date: '2026-07-01', tradeCount: 2, byCurrency: [] }
    const day2 = { date: '2026-07-03', tradeCount: 1, byCurrency: [] }
    const { requests } = mockApi({ 'GET /api/daily-trades': { byDate: [day1, day2] } as never })
    const { wrapper } = setup()

    const { result } = renderHook(() => useDailyTradesRangeQuery(['account-1'], from, to), { wrapper })

    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(Object.fromEntries(requests[0].query)).toEqual({ from: '2026-07-01', to: '2026-07-07' })
    expect([...result.current.data!.keys()]).toEqual(['2026-07-01', '2026-07-03'])
    expect(result.current.data!.get('2026-07-03')).toEqual(day2)
  })

  it('계좌가 없으면 부르지 않는다', async () => {
    const { requests } = mockApi({ 'GET /api/daily-trades': { byDate: [] } as never })
    const { wrapper } = setup()

    renderHook(() => useDailyTradesRangeQuery([], from, to), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(requests).toHaveLength(0)
  })

  it('5분 동안은 다시 마운트해도 재사용한다', async () => {
    const { requests } = mockApi({ 'GET /api/daily-trades': { byDate: [] } as never })
    const { wrapper } = setup()

    const first = renderHook(() => useDailyTradesRangeQuery(['account-1'], from, to), { wrapper })
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true))
    first.unmount()
    const second = renderHook(() => useDailyTradesRangeQuery(['account-1'], from, to), { wrapper })
    await waitFor(() => expect(second.result.current.isSuccess).toBe(true))

    expect(requests).toHaveLength(1)
  })
})

describe('사이클 이력(커서)', () => {
  it('계좌 이력은 경로·기간 쿼리로 받고 더 보기에 커서를 싣는다', async () => {
    const { requests } = mockApi({
      'GET /api/accounts/{accountId}/cycle-history': (req) =>
        (req.query.get('cursor') ? { items: [{ ticker: 'B' }], hasMore: false } : { items: [{ ticker: 'A' }], nextCursor: 'c1', hasMore: true }) as never,
    })
    const { wrapper } = setup()

    const { result } = renderHook(() => useAccountCycleHistoryQuery('account-1', { from: '2026-07-01' }), { wrapper })
    await waitFor(() => expect(result.current.cycleHistory).toHaveLength(1))
    await act(() => result.current.fetchNextPage())

    expect(requests.map((r) => [r.params.accountId, r.query.get('from'), r.query.get('cursor')])).toEqual([
      ['account-1', '2026-07-01', null],
      ['account-1', '2026-07-01', 'c1'],
    ])
    expect(result.current.cycleHistory.map((i) => (i as { ticker: string }).ticker)).toEqual(['A', 'B'])
  })

  it('전략 이력은 경로·기간 쿼리로 받고 더 보기에 커서를 싣는다', async () => {
    const { requests } = mockApi({
      'GET /api/trading-cycles/{id}/history': (req) =>
        (req.query.get('cursor') ? { items: [{ ticker: 'B' }], hasMore: false } : { items: [{ ticker: 'A' }], nextCursor: 'c1', hasMore: true }) as never,
    })
    const { wrapper } = setup()

    const { result } = renderHook(() => useStrategyCycleHistoryQuery('strategy-1', { to: '2026-07-31' }), { wrapper })
    await waitFor(() => expect(result.current.cycleHistory).toHaveLength(1))
    await act(() => result.current.fetchNextPage())

    expect(requests.map((r) => [r.params.id, r.query.get('to'), r.query.get('cursor')])).toEqual([
      ['strategy-1', '2026-07-31', null],
      ['strategy-1', '2026-07-31', 'c1'],
    ])
  })

  it('기간이 없거나(null) 전략이 없으면 부르지 않는다', async () => {
    const { requests } = mockApi({
      'GET /api/accounts/{accountId}/cycle-history': { items: [], hasMore: false } as never,
      'GET /api/trading-cycles/{id}/history': { items: [], hasMore: false } as never,
    })
    const { wrapper } = setup()

    renderHook(() => useAccountCycleHistoryQuery('account-1', null), { wrapper })
    renderHook(() => useStrategyCycleHistoryQuery(undefined, {}), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(requests).toHaveLength(0)
  })
})
