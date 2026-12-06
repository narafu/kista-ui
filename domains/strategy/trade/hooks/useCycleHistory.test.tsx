import type { ReactNode } from 'react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { useAccountCycleHistoryQuery } from './useCycleHistory'

const item = { createdAt: '2026-07-01T09:00:00Z', ticker: 'TSLA' }
const firstPage = { items: [item], nextCursor: 'c1', hasMore: true }

function setup() {
  const client: QueryClient = createQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const hook = renderHook(() => useAccountCycleHistoryQuery('account-1', {}), { wrapper })
  return { client, ...hook }
}

describe('useAccountCycleHistoryQuery', () => {
  it('keeps loaded pages instead of reporting an error when a refetch fails', async () => {
    let fail = false
    mockApi({ 'GET /api/accounts/{accountId}/cycle-history': () => (fail ? apiError(500, { detail: 'boom' }) : (firstPage as never)) })
    const { client, result } = setup()
    await waitFor(() => expect(result.current.cycleHistory).toHaveLength(1))

    fail = true
    await act(() => client.refetchQueries())

    expect(result.current.isError).toBe(false)
    expect(result.current.cycleHistory).toHaveLength(1)
  })

  it('reports a failed next page until the next attempt, even after another refetch succeeds', async () => {
    let mode: 'ok' | 'fail' | 'last' = 'ok'
    mockApi({
      'GET /api/accounts/{accountId}/cycle-history': () =>
        mode === 'fail' ? apiError(500, { detail: 'boom' }) : mode === 'last' ? ({ items: [], nextCursor: null, hasMore: false } as never) : (firstPage as never),
    })
    const { client, result } = setup()
    await waitFor(() => expect(result.current.cycleHistory).toHaveLength(1))

    mode = 'fail'
    await act(() => result.current.fetchNextPage())
    expect(result.current.isFetchNextPageError).toBe(true)

    mode = 'ok'
    await act(() => client.refetchQueries())
    expect(result.current.isFetchNextPageError).toBe(true)

    mode = 'last'
    await act(() => result.current.fetchNextPage())
    expect(result.current.isFetchNextPageError).toBe(false)
  })
})
