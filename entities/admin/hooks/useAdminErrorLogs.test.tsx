import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { adminKeys } from '../model/queryKeys'
import { useDeleteAdminErrorLogsMutation } from './useAdminErrorLogs'

const { softDeleteAdminErrorLogMock } = vi.hoisted(() => ({ softDeleteAdminErrorLogMock: vi.fn() }))

vi.mock('../api', () => ({ softDeleteAdminErrorLog: softDeleteAdminErrorLogMock }))
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('admin error-log mutation ownership', () => {
  it('invalidates errorLogsRoot when some deletion succeeded', async () => {
    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    softDeleteAdminErrorLogMock.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('boom'))

    const { result } = renderHook(() => useDeleteAdminErrorLogsMutation(), { wrapper: createWrapper(queryClient) })
    const results = await result.current.mutateAsync(['log-1', 'log-2'])

    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.errorLogsRoot() })
  })

  it('does not invalidate when every deletion failed', async () => {
    const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    softDeleteAdminErrorLogMock.mockRejectedValue(new Error('boom'))

    const { result } = renderHook(() => useDeleteAdminErrorLogsMutation(), { wrapper: createWrapper(queryClient) })
    await result.current.mutateAsync(['log-1', 'log-2'])

    expect(invalidate).not.toHaveBeenCalled()
  })
})
