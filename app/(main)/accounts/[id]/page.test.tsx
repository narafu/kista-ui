import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@shared/api/errors'
import { apiError, mockApi } from '@testing/mockApi'

const { getAuthTokenMock, notFoundMock } = vi.hoisted(() => ({
  getAuthTokenMock: vi.fn(),
  notFoundMock: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
}))

vi.mock('@shared/lib/auth/token', () => ({
  getAuthToken: getAuthTokenMock,
  requirePageToken: async (params: Promise<unknown>) => {
    const [resolvedParams, token] = await Promise.all([params, getAuthTokenMock()])
    if (!token) return notFoundMock()
    return { params: resolvedParams, token }
  },
}))
vi.mock('next/navigation', () => ({ notFound: notFoundMock }))
vi.mock('@screens/account-detail/AccountDetailContent', () => ({
  AccountDetailContent: () => null,
}))
vi.mock('@shared/ui/page-header/PageHeader', () => ({ PageHeader: () => null }))

import AccountDetailPage from './page'

describe('AccountDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('API_BASE_URL', 'http://api.test')
  })

  it('propagates an account server failure instead of converting it to not found', async () => {
    getAuthTokenMock.mockResolvedValue('server-token')
    mockApi({ 'GET /api/accounts/{id}': apiError(500, { detail: 'backend unavailable' }) })

    await expect(AccountDetailPage({ params: Promise.resolve({ id: 'account-1' }) })).rejects.toBeInstanceOf(ApiError)
    expect(notFoundMock).not.toHaveBeenCalled()
  })

  it.each([
    [404, '없는 계좌'],
    [403, '남의 계좌'],
    [400, '형식이 틀린 id'],
  ])('%s(%s)면 not-found로 보낸다', async (status) => {
    getAuthTokenMock.mockResolvedValue('server-token')
    mockApi({ 'GET /api/accounts/{id}': apiError(status, { detail: 'x' }) })

    await expect(AccountDetailPage({ params: Promise.resolve({ id: 'missing' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFoundMock).toHaveBeenCalledOnce()
  })
})
