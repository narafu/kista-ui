import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@shared/lib/api-client'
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
vi.mock('@widgets/account-detail', () => ({
  AccountDetailTabs: () => null,
  AccountDetailContent: () => null,
}))
vi.mock('@widgets/page-header', () => ({ PageHeader: () => null }))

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

  it('uses not found when the account lookup returns 404', async () => {
    getAuthTokenMock.mockResolvedValue('server-token')
    mockApi({ 'GET /api/accounts/{id}': apiError(404, { detail: 'not found' }) })

    await expect(AccountDetailPage({ params: Promise.resolve({ id: 'missing' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFoundMock).toHaveBeenCalledOnce()
  })
})
