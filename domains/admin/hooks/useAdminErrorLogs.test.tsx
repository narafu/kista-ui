import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { useAdminErrorLogsQuery, useDeleteAdminErrorLogsMutation } from './useAdminErrorLogs'

const LIST = 'GET /api/admin/logs/errors' as const
const DELETE = 'DELETE /api/admin/logs/errors/{id}' as const

function setup(handlers: Parameters<typeof mockApi>[0]) {
  const { requests } = mockApi({ [LIST]: { items: [], hasMore: false }, ...handlers })
  const queryClient = createQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  const list = renderHook(() => useAdminErrorLogsQuery({ size: 10 }), { wrapper })
  const remove = renderHook(() => useDeleteAdminErrorLogsMutation(), { wrapper })
  return { requests, list, remove }
}

const listGets = (requests: { method: string; path: string }[]) => requests.filter((r) => r.method === 'GET' && r.path === '/api/admin/logs/errors')

describe('useDeleteAdminErrorLogsMutation', () => {
  it('일부만 지워져도 목록을 다시 받는다', async () => {
    const { requests, list, remove } = setup({ [DELETE]: (req) => (req.params.id === 'bad' ? apiError(500) : undefined) })
    await waitFor(() => expect(list.result.current.isLoading).toBe(false))

    await remove.result.current.mutateAsync(['ok', 'bad'])

    await waitFor(() => expect(listGets(requests)).toHaveLength(2))
    expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path).sort()).toEqual(['/api/admin/logs/errors/bad', '/api/admin/logs/errors/ok'])
  })

  it('전부 실패하면 다시 받지 않는다', async () => {
    const { requests, list, remove } = setup({ [DELETE]: apiError(500) })
    await waitFor(() => expect(list.result.current.isLoading).toBe(false))

    await remove.result.current.mutateAsync(['a', 'b'])

    expect(listGets(requests)).toHaveLength(1)
  })
})
