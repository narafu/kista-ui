import { describe, expect, it, vi, beforeEach } from 'vitest'

const fetchEitherMock = vi.fn()

vi.mock('@shared/lib/api-client', () => ({
  fetchEither: (...args: unknown[]) => fetchEitherMock(...args),
}))

describe('trade api', () => {
  beforeEach(() => {
    fetchEitherMock.mockReset()
  })

  it('getAccountCycleHistory builds full query string with from/to/cursor/size', async () => {
    const { getAccountCycleHistory } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [], nextCursor: null, hasMore: false })

    await getAccountCycleHistory('account-1', { from: '2026-01-01', to: '2026-02-01', cursor: 'abc', size: 20 }, 'token-1')

    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/accounts/account-1/cycle-history?from=2026-01-01&to=2026-02-01&cursor=abc&size=20',
      { method: 'GET' },
      'token-1'
    )
  })

  it('getAccountCycleHistory omits query string when no params given', async () => {
    const { getAccountCycleHistory } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [], nextCursor: null, hasMore: false })

    await getAccountCycleHistory('account-1', {}, undefined)

    expect(fetchEitherMock).toHaveBeenCalledWith('/api/accounts/account-1/cycle-history', { method: 'GET' }, undefined)
  })

  it('getStrategyCycleHistory targets trading-cycles history endpoint', async () => {
    const { getStrategyCycleHistory } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ items: [], nextCursor: null, hasMore: false })

    await getStrategyCycleHistory('strategy-1', { from: '2026-01-01' })

    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/trading-cycles/strategy-1/history?from=2026-01-01',
      { method: 'GET' },
      undefined
    )
  })

  it('getAccountPortfolio routes through fetchEither so Server and Client Components share it', async () => {
    const { getAccountPortfolio } = await import('./index')
    fetchEitherMock.mockResolvedValueOnce({ positions: [], summary: {} })

    const result = await getAccountPortfolio('account-1', 'token-1')

    expect(fetchEitherMock).toHaveBeenCalledWith('/api/accounts/account-1/portfolio', { method: 'GET' }, 'token-1')
    expect(result.positions).toEqual([])
  })

  it('getDailyTransactionsBatch builds date-range query for the user-scoped batch endpoint', async () => {
    const { getDailyTransactionsBatch } = await import('./index')
    const batch = { items: [] }
    fetchEitherMock.mockResolvedValueOnce(batch)

    const result = await getDailyTransactionsBatch({ from: '2026-01-01', to: '2026-01-31' }, 'token-1')

    expect(fetchEitherMock).toHaveBeenCalledWith(
      '/api/daily-trades?from=2026-01-01&to=2026-01-31',
      { method: 'GET' },
      'token-1'
    )
    expect(result).toBe(batch)
  })
})
