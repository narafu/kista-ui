import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const clientFetchMock = vi.fn()

vi.mock('@shared/lib/api-client', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public readonly status: number,
      public readonly body: unknown,
    ) {
      super(`API error ${status}`)
    }
  },
  clientFetch: (...args: unknown[]) => clientFetchMock(...args),
}))

describe('market api', () => {
  beforeEach(() => {
    clientFetchMock.mockReset()
    // API_BASE_URL은 모듈 top-level에서 1회 평가되므로, env 스텁이 반영되도록 매 테스트 재-import한다
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('getMonthlyHolidaysClient requests via clientFetch (Route Handler proxy)', async () => {
    const { getMonthlyHolidaysClient } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({ items: ['2026-02-14'] })

    const result = await getMonthlyHolidaysClient(2026, 2)

    expect(clientFetchMock).toHaveBeenCalledWith('/api/market/holidays?year=2026&month=2')
    expect(result).toEqual(['2026-02-14'])
  })

  it('getMonthlyHolidaysPublic (unauthenticated) calls kista-api directly and returns json on success', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://kista-api.fly.dev')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ items: ['2026-03-01'] }) })
    vi.stubGlobal('fetch', fetchMock)

    const { getMonthlyHolidaysPublic } = await import('./index')
    const result = await getMonthlyHolidaysPublic(2026, 3)

    expect(fetchMock).toHaveBeenCalledWith('https://kista-api.fly.dev/api/market/holidays?year=2026&month=3')
    expect(result).toEqual(['2026-03-01'])
  })

  it('getMonthlyHolidaysPublic rejects a failed upstream response instead of returning empty holidays', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://kista-api.fly.dev')
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503, json: () => Promise.resolve({ detail: 'upstream unavailable' }) })
    vi.stubGlobal('fetch', fetchMock)

    const { getMonthlyHolidaysPublic } = await import('./index')

    await expect(getMonthlyHolidaysPublic(2026, 4)).rejects.toMatchObject({ status: 503 })
  })

  it('getCandlesClient defaults count to CHART_CANDLE_COUNT (600) and builds ticker query', async () => {
    const { getCandlesClient } = await import('./index')
    const candles = [{ date: '2026-01-02', close: 1 }]
    clientFetchMock.mockResolvedValueOnce({ items: candles })

    const result = await getCandlesClient('TQQQ')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/market/candles?ticker=TQQQ&count=600')
    expect(result).toEqual(candles)
  })

  it('getCandlesRangeClient unwraps items', async () => {
    const { getCandlesRangeClient } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({ items: [{ date: '2026-01-02' }] })

    const result = await getCandlesRangeClient('TQQQ', '2026-01-01', '2026-01-31')

    expect(clientFetchMock).toHaveBeenCalledWith('/api/market/candles?ticker=TQQQ&from=2026-01-01&to=2026-01-31')
    expect(result).toEqual([{ date: '2026-01-02' }])
  })

  it('getFearGreedClient hits the fear-greed endpoint', async () => {
    const { getFearGreedClient } = await import('./index')
    clientFetchMock.mockResolvedValueOnce({ value: 50 })

    await getFearGreedClient(30)

    expect(clientFetchMock).toHaveBeenCalledWith('/api/market/fear-greed?days=30')
  })
})
