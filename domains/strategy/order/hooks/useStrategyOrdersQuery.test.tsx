import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import { useStrategyOrdersQuery } from './useStrategyOrdersQuery'

describe('useStrategyOrdersQuery', () => {
  it('경로·필터 쿼리로 받고 더 보기에 커서를 싣는다', async () => {
    const { requests } = mockApi({
      'GET /api/trading-cycles/{id}/orders': (req) =>
        (req.query.get('cursor') ? { items: [{ id: 2 }], hasMore: false } : { items: [{ id: 1 }], nextCursor: 'c1', hasMore: true }) as never,
    })
    const client = createQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

    const { result } = renderHook(() => useStrategyOrdersQuery('strategy-1', { size: 20, direction: 'BUY' }), { wrapper })
    await waitFor(() => expect(result.current.items).toHaveLength(1))
    await act(() => result.current.fetchNextPage())

    expect(requests.map((r) => [r.params.id, r.query.get('size'), r.query.get('direction'), r.query.get('cursor')])).toEqual([
      ['strategy-1', '20', 'BUY', null],
      ['strategy-1', '20', 'BUY', 'c1'],
    ])
    expect(result.current.items).toHaveLength(2)
  })

  it('enabled가 false면 부르지 않는다', async () => {
    const { requests } = mockApi({ 'GET /api/trading-cycles/{id}/orders': { items: [], hasMore: false } as never })
    const client = createQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

    renderHook(() => useStrategyOrdersQuery('strategy-1', { size: 20 }, { enabled: false }), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(requests).toHaveLength(0)
  })
})
