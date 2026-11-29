import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { adminKeys } from '../model/queryKeys'
import {
  useApproveUserMutation,
  useChangeUserRoleMutation,
  useDeleteAdminUserMutation,
  useRejectUserMutation,
} from './useAdminQueries'

const {
  approveAdminUserMock,
  rejectAdminUserMock,
  changeAdminUserRoleMock,
  deleteAdminUserMock,
} = vi.hoisted(() => ({
  approveAdminUserMock: vi.fn(),
  rejectAdminUserMock: vi.fn(),
  changeAdminUserRoleMock: vi.fn(),
  deleteAdminUserMock: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

vi.mock('../api', () => ({
  listAdminUsers: vi.fn(),
  approveAdminUser: approveAdminUserMock,
  rejectAdminUser: rejectAdminUserMock,
  changeAdminUserRole: changeAdminUserRoleMock,
  deleteAdminUser: deleteAdminUserMock,
}))

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
}

describe('admin user mutation ownership', () => {
  beforeEach(() => {
    approveAdminUserMock.mockReset().mockResolvedValue(undefined)
    rejectAdminUserMock.mockReset().mockResolvedValue(undefined)
    changeAdminUserRoleMock.mockReset().mockResolvedValue(undefined)
    deleteAdminUserMock.mockReset().mockResolvedValue(undefined)
  })

  it.each([
    ['approve', useApproveUserMutation, 'user-1'],
    ['reject', useRejectUserMutation, 'user-1'],
  ])('invalidates the user lists and stats after %s succeeds', async (_name, useMutationHook, userId) => {
    const queryClient = createTestQueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMutationHook(), { wrapper: createWrapper(queryClient) })

    await result.current.mutateAsync(userId)

    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.usersRoot() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.stats() })
  })

  it('invalidates every admin cache after withdraw succeeds', async () => {
    const queryClient = createTestQueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDeleteAdminUserMutation(), { wrapper: createWrapper(queryClient) })

    await result.current.mutateAsync('user-1')

    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.all })
  })

  it('invalidates the user lists and stats after a role change succeeds', async () => {
    const queryClient = createTestQueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useChangeUserRoleMutation(), { wrapper: createWrapper(queryClient) })

    await result.current.mutateAsync({ userId: 'user-1', role: 'ADMIN' })

    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.usersRoot() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.stats() })
  })
})
