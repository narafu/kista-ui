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

  it('getStrategyOrdersPreview normalizes orders/position and defaults optional fields', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({
      tradeDate: '2026-01-01',
      position: {
        ticker: 'TQQQ',
        holdings: 10,
        averagePrice: '20.50',
        deposit: '100.00',
        totalAssets: '300.00',
        priceOffsetRate: '5.00',
        currentRound: 3,
        unitAmount: '50.00',
        referencePrice: '19.00',
        targetPrice: '21.00',
      },
      orders: [
        { ticker: 'TQQQ', orderType: 'LOC', direction: 'BUY', quantity: '5', price: '20.00' },
      ],
    })

    const result = await getStrategyOrdersPreview('strategy-1')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/preview', { method: 'GET' })
    expect(result.orders[0]).toEqual({
      ticker: 'TQQQ',
      orderType: 'LOC',
      direction: 'BUY',
      quantity: 5,
      price: '20.00',
    })
    expect(result.position?.holdings).toBe(10)
    expect(result.skipReason).toBeNull()
    expect(result.todayOrders).toEqual([])
    expect(result.otherStrategiesPlannedBuyUsd).toBe('0')
  })

  it('getStrategyOrdersPreview passes through null position and present skipReason/todayOrders', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({
      tradeDate: '2026-01-01',
      position: null,
      orders: [],
      skipReason: 'NO_CYCLE_HISTORY',
      todayOrders: [
        { id: 'order-1', ticker: 'TQQQ', direction: 'BUY', orderType: 'LOC', quantity: 3, price: '20.00', status: 'PLACED' },
      ],
      otherStrategiesPlannedBuyUsd: '150.00',
    })

    const result = await getStrategyOrdersPreview('strategy-1')

    expect(result.position).toBeNull()
    expect(result.skipReason).toBe('NO_CYCLE_HISTORY')
    expect(result.todayOrders).toEqual([
      { id: 'order-1', ticker: 'TQQQ', direction: 'BUY', orderType: 'LOC', quantity: 3, price: '20.00', status: 'PLACED' },
    ])
    expect(result.otherStrategiesPlannedBuyUsd).toBe('150.00')
  })

  it('getStrategyOrdersPreview calls kista-api directly with the token when provided (Server Component prefetch)', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    apiFetchMock.mockResolvedValueOnce({
      tradeDate: '2026-01-01',
      position: null,
      orders: [],
      skipReason: null,
      todayOrders: [],
      otherStrategiesPlannedBuyUsd: '0',
    })

    const result = await getStrategyOrdersPreview('strategy-1', 'token-abc')

    expect(apiFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/preview', { method: 'GET' }, 'token-abc')
    expect(clientFetchMock).not.toHaveBeenCalled()
    expect(result.tradeDate).toBe('2026-01-01')
  })

  it('getAccountOrderPreviews normalizes each entry of the batch response map', async () => {
    const { getAccountOrderPreviews } = await import('./index')
    apiFetchMock.mockResolvedValueOnce({
      'strategy-1': {
        tradeDate: '2026-01-01',
        position: null,
        orders: [],
        skipReason: null,
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: '0',
      },
      'strategy-2': {
        tradeDate: '2026-01-01',
        position: null,
        orders: [],
        skipReason: 'NO_CYCLE_HISTORY',
        todayOrders: [],
        otherStrategiesPlannedBuyUsd: '0',
      },
    })

    const result = await getAccountOrderPreviews('account-1', 'token-abc')

    expect(apiFetchMock).toHaveBeenCalledWith(
      '/api/accounts/account-1/trading-cycles/previews',
      { method: 'GET' },
      'token-abc',
    )
    expect(Object.keys(result)).toEqual(['strategy-1', 'strategy-2'])
    expect(result['strategy-2'].skipReason).toBe('NO_CYCLE_HISTORY')
  })

  it('getStrategyOrderPreviewsById groups strategies by accountId and calls the batch endpoint once per account', async () => {
    const { getStrategyOrderPreviewsById } = await import('./index')
    apiFetchMock.mockImplementation((path: string) => {
      if (path === '/api/accounts/account-1/trading-cycles/previews') {
        return Promise.resolve({
          'strategy-1': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' },
        })
      }
      return Promise.resolve({
        'strategy-2': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' },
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
      'strategy-1': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' },
      'strategy-2': { tradeDate: '2026-01-01', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' },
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

  it('listStrategyOrders sends only provided params, unwraps the cursor envelope and normalizes items', async () => {
    const { listStrategyOrders } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({
      items: [
        { id: 'o1', tradeDate: '2026-01-01', direction: 'BUY', orderType: 'LOC', quantity: 5, price: '20.00', status: 'FILLED', filledQuantity: 5, filledPrice: '20.00' },
        { id: 'o2', tradeDate: '2026-01-02', direction: 'SELL', orderType: 'MOC', quantity: 3, price: '21.00', status: 'PLANNED', filledQuantity: null, filledPrice: null },
      ],
      nextCursor: 'c2',
      hasMore: true,
    })

    const result = await listStrategyOrders('strategy-1', { from: '2026-01-01', to: '2026-01-31', direction: 'BUY', orderType: 'LOC', status: 'FILLED', cursor: 'c1', size: 20 })

    const url = clientFetchMock.mock.calls.at(-1)?.[0] as string
    const qs = new URLSearchParams(url.split('?')[1])
    expect(url.startsWith('/api/trading-cycles/strategy-1/orders?')).toBe(true)
    expect(Object.fromEntries(qs)).toEqual({ from: '2026-01-01', to: '2026-01-31', direction: 'BUY', orderType: 'LOC', status: 'FILLED', cursor: 'c1', size: '20' })
    expect(result.nextCursor).toBe('c2')
    expect(result.hasMore).toBe(true)
    expect(result.items[0].filledQuantity).toBe(5)
    expect(result.items[1].filledQuantity).toBeNull()
    expect(result.items[1].filledPrice).toBeNull()
  })

  it('listStrategyOrders omits query string when no params given', async () => {
    const { listStrategyOrders } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({ items: [], hasMore: false })

    await listStrategyOrders('strategy-1')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/trading-cycles/strategy-1/orders')
  })

  it('listStrategyOrders excludes ticker field from normalized result', async () => {
    const { listStrategyOrders } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({
      items: [
        { id: 'o1', ticker: 'TQQQ', tradeDate: '2026-01-01', direction: 'BUY', orderType: 'LOC', quantity: 5, price: '20.00', status: 'FILLED', filledQuantity: 5, filledPrice: '20.00' },
      ],
      hasMore: false,
    })

    const { items } = await listStrategyOrders('strategy-1')

    expect(items[0]).toEqual({
      id: 'o1',
      tradeDate: '2026-01-01',
      direction: 'BUY',
      orderType: 'LOC',
      quantity: 5,
      price: '20.00',
      status: 'FILLED',
      filledQuantity: 5,
      filledPrice: '20.00',
    })
    expect(Object.keys(items[0])).not.toContain('ticker')
  })

  it('normalizes a missing or null ledgerCheck to null', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    const base = { tradeDate: '2026-07-18', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' }
    clientFetchMock.mockResolvedValueOnce(base)
    clientFetchMock.mockResolvedValueOnce({ ...base, ledgerCheck: null })

    expect((await getStrategyOrdersPreview('strategy-1')).ledgerCheck).toBeNull()
    expect((await getStrategyOrdersPreview('strategy-1')).ledgerCheck).toBeNull()
  })

  it('normalizes warnings, and treats a missing (older) response as no warnings', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    const base = { tradeDate: '2026-07-18', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' }
    clientFetchMock.mockResolvedValueOnce(base)
    clientFetchMock.mockResolvedValueOnce({ ...base, warnings: [{ code: 'LEDGER_SHORTFALL', detail: '원장 부족' }] })

    expect((await getStrategyOrdersPreview('strategy-1')).warnings).toEqual([])
    expect((await getStrategyOrdersPreview('strategy-1')).warnings).toEqual([{ code: 'LEDGER_SHORTFALL', detail: '원장 부족' }])
  })

  it('drops malformed warning entries (null, non-object, missing string code) without throwing', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    const base = { tradeDate: '2026-07-18', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' }
    clientFetchMock.mockResolvedValueOnce({ ...base, warnings: [null, 'x', 3, { detail: 'no code' }, { code: 7 }, { code: 'LEDGER_SHORTFALL', detail: '원장 부족' }] })

    expect((await getStrategyOrdersPreview('strategy-1')).warnings).toEqual([{ code: 'LEDGER_SHORTFALL', detail: '원장 부족' }])
  })

  it('keeps marketClosedToday as a boolean and leaves it undefined for older responses', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    const base = { tradeDate: '2026-07-18', position: null, orders: [], skipReason: null, todayOrders: [], otherStrategiesPlannedBuyUsd: '0' }
    for (const [marketClosedToday, expected] of [[true, true], [false, false], [undefined, undefined], [null, undefined]]) {
      clientFetchMock.mockResolvedValueOnce({ ...base, marketClosedToday })
      expect((await getStrategyOrdersPreview('strategy-1')).marketClosedToday).toBe(expected)
    }
  })

  it('normalizes a populated ledgerCheck', async () => {
    const { getStrategyOrdersPreview } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({
      tradeDate: '2026-07-18',
      position: null,
      orders: [],
      skipReason: null,
      todayOrders: [],
      otherStrategiesPlannedBuyUsd: '0',
      ledgerCheck: { remainingLedger: '120.5', requiredBuyUsd: 200, sufficient: false, trimmed: false },
    })

    const result = await getStrategyOrdersPreview('strategy-1')

    expect(result.ledgerCheck).toEqual({ remainingLedger: 120.5, requiredBuyUsd: 200, sufficient: false, trimmed: false })
  })
})
