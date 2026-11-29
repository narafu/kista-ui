import { describe, expect, it, vi, beforeEach } from 'vitest'
import {
  listAdminUsers,
  listAdminUserAccounts,
  listAdminAccounts,
  listAdminErrorLogs,
  listAdminStrategies,
  softDeleteAdminErrorLog,
  updateAdminStrategyStatus,
} from './index'
import type {
  AdminAccount,
  AdminStrategy,
} from '../model/types'

const {
  apiFetchMock,
  fetchEitherMock,
  clientFetchMock,
  jsonBodyMock,
} = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  fetchEitherMock: vi.fn(),
  clientFetchMock: vi.fn(),
  jsonBodyMock: vi.fn(),
}))

vi.mock('@shared/lib/api-client', () => ({
  apiFetch: apiFetchMock,
  clientFetch: clientFetchMock,
  fetchEither: fetchEitherMock,
  jsonBody: jsonBodyMock,
}))

describe('entities/admin/api admin trade correction APIs', () => {
  beforeEach(() => {
    apiFetchMock.mockReset()
    fetchEitherMock.mockReset()
    clientFetchMock.mockReset()
    jsonBodyMock.mockReset()
    jsonBodyMock.mockImplementation((method: string, body: unknown) => ({ method, body }))
  })

  it('lists admin users with status, range, size and cursor query parameters', async () => {
    const page = { items: [], hasMore: false }
    clientFetchMock.mockResolvedValue(page)

    const result = await listAdminUsers({ status: 'PENDING', from: '2026-07-01', to: '2026-07-31', size: 5, cursor: 'c1' })

    expect(result).toEqual(page)
    expect(clientFetchMock).toHaveBeenCalledWith('/api/admin/users?status=PENDING&from=2026-07-01&to=2026-07-31&size=5&cursor=c1')
  })

  it('lists admin accounts as a cursor page', async () => {
    const page = { items: [], hasMore: false }
    clientFetchMock.mockResolvedValue(page)

    expect(await listAdminAccounts()).toEqual(page)
    expect(clientFetchMock).toHaveBeenCalledWith('/api/admin/accounts')
  })

  it('unwraps the items of a user accounts list', async () => {
    const items: AdminAccount[] = [
      {
        id: 'account-1',
        userId: 'user-1',
        ownerNickname: '홍길동',
        nickname: '키움 메인',
        accountNoMasked: '123-45****',
        broker: 'TOSS',
        strategies: [],
      },
    ]
    clientFetchMock.mockResolvedValue({ items })

    expect(await listAdminUserAccounts('user-1')).toEqual(items)
    expect(clientFetchMock).toHaveBeenCalledWith('/api/admin/users/user-1/accounts')
  })

  it('unwraps the items of an account strategies list', async () => {
    const items: AdminStrategy[] = [
      {
        id: 'strategy-1',
        type: 'PRIVACY',
        status: 'ACTIVE',
        ticker: 'SOXL',
        cycleSeedType: 'MAX',
      },
    ]
    clientFetchMock.mockResolvedValue({ items })

    expect(await listAdminStrategies('account-1')).toEqual(items)
    expect(clientFetchMock).toHaveBeenCalledWith('/api/admin/accounts/account-1/strategies')
  })

  it('updates admin strategy status through the client route handler', async () => {
    clientFetchMock.mockResolvedValue(undefined)

    await updateAdminStrategyStatus('account-1', 'strategy-1', 'PAUSED')

    expect(jsonBodyMock).toHaveBeenCalledWith('PATCH', { status: 'PAUSED' })
    expect(clientFetchMock).toHaveBeenCalledWith(
      '/api/admin/accounts/account-1/strategies/strategy-1/status',
      { method: 'PATCH', body: { status: 'PAUSED' } },
    )
  })

  it('lists admin error logs with the date range query', async () => {
    const page = { items: [], hasMore: false }
    clientFetchMock.mockResolvedValue(page)

    expect(await listAdminErrorLogs({ from: '2026-07-01', to: '2026-07-02' })).toEqual(page)
    expect(clientFetchMock).toHaveBeenCalledWith('/api/admin/logs/errors?from=2026-07-01&to=2026-07-02')
  })

  it('soft deletes an admin error log through the client route handler', async () => {
    clientFetchMock.mockResolvedValue(undefined)

    await softDeleteAdminErrorLog('log-1')

    expect(clientFetchMock).toHaveBeenCalledWith(
      '/api/admin/logs/errors/log-1',
      { method: 'DELETE' },
    )
  })
})
