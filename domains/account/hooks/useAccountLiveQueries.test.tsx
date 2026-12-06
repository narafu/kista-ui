import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it } from 'vitest'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { useAccountPricesQuery } from './useAccountQueries'

function setup() {
  const queryClient = createQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  return { queryClient, wrapper }
}

describe('useAccountPricesQuery', () => {
  it('종목을 정렬한 키로 받고 시세를 못 받은(null) 종목은 뺀다', async () => {
    const { requests } = mockApi({
      'GET /api/accounts/{accountId}/prices': { prices: [{ ticker: 'SPY', price: 500 }, { ticker: 'TQQQ', price: null }] } as never,
    })
    const { queryClient, wrapper } = setup()

    const { result } = renderHook(() => useAccountPricesQuery('account-1', ['TQQQ', 'SPY']), { wrapper })

    await waitFor(() => expect(result.current.data).toEqual({ SPY: 500 }))
    expect(requests[0].query.getAll('tickers')).toEqual(['SPY', 'TQQQ'])
    const sortedKey = $api.queryOptions('get', '/api/accounts/{accountId}/prices', { params: { path: { accountId: 'account-1' }, query: { tickers: ['SPY', 'TQQQ'] as never } } }).queryKey
    expect(queryClient.getQueryData(sortedKey)).toBeDefined()
  })

  it('시세는 마운트마다 다시 받는다(staleTime 0)', async () => {
    const { requests } = mockApi({ 'GET /api/accounts/{accountId}/prices': { prices: [] } as never })
    const { wrapper } = setup()

    const first = renderHook(() => useAccountPricesQuery('account-1', ['SPY']), { wrapper })
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true))
    first.unmount()
    const second = renderHook(() => useAccountPricesQuery('account-1', ['SPY']), { wrapper })
    await waitFor(() => expect(requests).toHaveLength(2))
    second.unmount()
  })

  it('요청 실패는 isError로 전달한다', async () => {
    mockApi({ 'GET /api/accounts/{accountId}/prices': () => apiError(500, { detail: 'boom' }) })
    const { wrapper } = setup()

    const { result } = renderHook(() => useAccountPricesQuery('account-1', ['SPY']), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('종목이 없으면 요청하지 않는다', async () => {
    const { requests } = mockApi({ 'GET /api/accounts/{accountId}/prices': { prices: [] } as never })
    const { wrapper } = setup()

    renderHook(() => useAccountPricesQuery('account-1', []), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(requests).toHaveLength(0)
  })
})
