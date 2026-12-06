import { beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, mockApi } from '@testing/mockApi'
import { loadAccountAndStrategyForEdit, loadAccountForNewStrategy, loadStrategyForAccount } from './loadStrategyFormContext'

const account = { id: 'account-1', nickname: 'main', broker: 'TOSS' }
const strategy = { id: 'strategy-1', accountId: 'account-1', ticker: 'TQQQ', type: 'INFINITE' }

describe('strategy form route context', () => {
  beforeEach(() => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
  })

  it('propagates an account transport failure from the new-strategy loader', async () => {
    mockApi({ 'GET /api/accounts/{id}': apiError(500, { detail: 'backend unavailable' }) } as never)

    await expect(loadAccountForNewStrategy('account-1', 'server-token')).rejects.toMatchObject({ status: 500 })
  })

  it('propagates a strategy transport failure from the edit loader', async () => {
    mockApi({
      'GET /api/accounts/{id}': account,
      'GET /api/trading-cycles/{id}': apiError(500, { detail: 'backend unavailable' }),
    } as never)

    await expect(loadAccountAndStrategyForEdit('account-1', 'strategy-1', 'server-token')).rejects.toMatchObject({ status: 500 })
  })

  it('returns null only when the route resources answer 404', async () => {
    mockApi({
      'GET /api/accounts/{id}': apiError(404),
      'GET /api/trading-cycles/{id}': apiError(404),
    } as never)

    await expect(loadAccountAndStrategyForEdit('missing', 'missing', 'server-token')).resolves.toBeNull()
  })

  it('returns null for a strategy that belongs to another account', async () => {
    mockApi({ 'GET /api/trading-cycles/{id}': { ...strategy, accountId: 'other' } } as never)

    await expect(loadStrategyForAccount('account-1', 'strategy-1', 'server-token')).resolves.toBeNull()
  })

  it('returns null for an archived strategy (the old account list never returned it)', async () => {
    mockApi({ 'GET /api/trading-cycles/{id}': { ...strategy, status: 'ARCHIVED' } } as never)

    await expect(loadStrategyForAccount('account-1', 'strategy-1', 'server-token')).resolves.toBeNull()
  })

  it.each([400, 403])('returns null when the strategy lookup answers %i (malformed id, another user)', async (status) => {
    mockApi({ 'GET /api/trading-cycles/{id}': apiError(status) } as never)

    await expect(loadStrategyForAccount('account-1', 'strategy-1', 'server-token')).resolves.toBeNull()
  })

  it('loads the account and its strategy', async () => {
    mockApi({ 'GET /api/accounts/{id}': account, 'GET /api/trading-cycles/{id}': strategy } as never)

    await expect(loadAccountAndStrategyForEdit('account-1', 'strategy-1', 'server-token')).resolves.toMatchObject({
      account: { id: 'account-1' },
      strategy: { id: 'strategy-1' },
    })
  })
})
