import { describe, expect, it, vi, beforeEach } from 'vitest'

const clientFetchMock = vi.fn()
const apiFetchMock = vi.fn()

vi.mock('@shared/lib/api-client', () => ({
  clientFetch: (...args: unknown[]) => clientFetchMock(...args),
  apiFetch: (...args: unknown[]) => apiFetchMock(...args),
  fetchEither: (path: string, options: unknown, token?: string) =>
    token ? apiFetchMock(path, options, token) : clientFetchMock(path, options),
}))

describe('order api', () => {
  beforeEach(() => {
    clientFetchMock.mockReset()
    apiFetchMock.mockReset()
  })

  it('getStrategyOrdersPreview GETs the preview endpoint and returns the response as is', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    const preview = { tradeDate: '2026-01-01', position: null, orders: [{ ticker: 'TQQQ', orderType: 'LOC', direction: 'BUY', quantity: 5, price: 20, timing: 'AT_CLOSE' }] }
    clientFetchMock.mockResolvedValueOnce(preview)

    expect(await getStrategyOrdersPreview('strategy-1')).toBe(preview)
    expect(clientFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/preview', { method: 'GET' })
  })

  it('getStrategyOrdersPreview calls kista-api directly with the token when provided (Server Component prefetch)', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    apiFetchMock.mockResolvedValueOnce({
      tradeDate: '2026-01-01',
      position: null,
      orders: [],
      skipReason: null,
      todayOrders: [],
      otherStrategiesPlannedBuyUsd: 0,
    })

    const result = await getStrategyOrdersPreview('strategy-1', 'token-abc')

    expect(apiFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/preview', { method: 'GET' }, 'token-abc')
    expect(clientFetchMock).not.toHaveBeenCalled()
    expect(result.tradeDate).toBe('2026-01-01')
  })

  it('getAccountOrderPreviews returns the batch response map as is', async () => {
    const { getAccountOrderPreviews } = await import('./index')
    apiFetchMock.mockResolvedValueOnce({
      'strategy-1': {
        tradeDate: '2026-01-01',
        position: null,
        orders: [],
        skipReason: null,
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: 0,
      },
      'strategy-2': {
        tradeDate: '2026-01-01',
        position: null,
        orders: [],
        skipReason: 'NO_CYCLE_HISTORY',
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: 0,
      },
    })

    const result = await getAccountOrderPreviews('account-1', 'token-abc')

    expect(apiFetchMock).toHaveBeenCalledWith(
      '/api/accounts/account-1/trading-cycles/previews',
      { method: 'GET' },
      'token-abc',
    )
    expect(result).toBe(await apiFetchMock.mock.results[0].value)
  })

  it('getStrategyOrderPreviewsById groups strategies by accountId and calls the batch endpoint once per account', async () => {
    const { getStrategyOrderPreviewsById } = await import('./index')
    apiFetchMock.mockImplementation((path: string) => {
      if (path === '/api/accounts/account-1/trading-cycles/previews') {
        return Promise.resolve({
          'strategy-1': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: 0 },
        })
      }
      return Promise.resolve({
        'strategy-2': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: 0 },
      })
    })

    const result = await getStrategyOrderPreviewsById(
      [
        { id: 'strategy-1', accountId: 'account-1' },
        { id: 'strategy-2', accountId: 'account-2' },
      ],
      'token-abc',
    )

    expect(apiFetchMock).toHaveBeenCalledTimes(2)
    expect(Object.keys(result).sort()).toEqual(['strategy-1', 'strategy-2'])
  })

  it('getStrategyOrderPreviewsById calls the batch endpoint once for strategies sharing an account', async () => {
    const { getStrategyOrderPreviewsById } = await import('./index')
    apiFetchMock.mockResolvedValueOnce({
      'strategy-1': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: 0 },
      'strategy-2': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: 0 },
    })

    await getStrategyOrderPreviewsById(
      [
        { id: 'strategy-1', accountId: 'account-1' },
        { id: 'strategy-2', accountId: 'account-1' },
      ],
      'token-abc',
    )

    expect(apiFetchMock).toHaveBeenCalledTimes(1)
  })

  it('getStrategyOrderPreviewsById omits an account whose batch call fails', async () => {
    const { getStrategyOrderPreviewsById } = await import('./index')
    apiFetchMock.mockRejectedValueOnce(new Error('network error'))

    const result = await getStrategyOrderPreviewsById([{ id: 'strategy-1', accountId: 'account-1' }], 'token-abc')

    expect(result).toEqual({})
  })

  it('cancelAllOrders issues DELETE to the trading-cycles execute endpoint', async () => {
    const { cancelAllOrders } = await import('./index')
    const summary = { cancelledCount: 2, failedCount: 0 }
    clientFetchMock.mockResolvedValueOnce(summary)

    const result = await cancelAllOrders('strategy-1')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/execute', { method: 'DELETE' })
    expect(result).toBe(summary)
  })

  it('cancelOneOrder issues DELETE to the single order endpoint', async () => {
    const { cancelOneOrder } = await import('./index')
    clientFetchMock.mockResolvedValueOnce(undefined)

    await cancelOneOrder('order-1')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/orders/order-1', { method: 'DELETE' })
  })

  it('listStrategyOrders sends only provided params and returns the cursor envelope as is', async () => {
    const { listStrategyOrders } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({
      items: [
        { id: 'o1', tradeDate: '2026-01-01', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'FILLED', filledQuantity: 5, filledPrice: 20 },
        { id: 'o2', tradeDate: '2026-01-02', direction: 'SELL', orderType: 'MOC', quantity: 3, price: 21, status: 'PLANNED', filledQuantity: null, filledPrice: null },
      ],
      nextCursor: 'c2',
      hasMore: true,
    })

    const result = await listStrategyOrders('strategy-1', { from: '2026-01-01', to: '2026-01-31', direction: 'BUY', orderType: 'LOC', status: 'FILLED', cursor: 'c1', size: 20 })

    const url = clientFetchMock.mock.calls.at(-1)?.[0] as string
    const qs = new URLSearchParams(url.split('?')[1])
    expect(url.startsWith('/api/trading-cycles/strategy-1/orders?')).toBe(true)
    expect(Object.fromEntries(qs)).toEqual({ from: '2026-01-01', to: '2026-01-31', direction: 'BUY', orderType: 'LOC', status: 'FILLED', cursor: 'c1', size: '20' })
    expect(result).toBe(await clientFetchMock.mock.results.at(-1)?.value)
  })

  it('listStrategyOrders omits query string when no params given', async () => {
    const { listStrategyOrders } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({ items: [], hasMore: false })

    await listStrategyOrders('strategy-1')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/orders')
  })
})
