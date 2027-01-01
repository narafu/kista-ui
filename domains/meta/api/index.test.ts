import { afterEach, describe, expect, it, vi } from 'vitest'

describe('getMetaBundle', () => {
  const originalApiBaseUrl = process.env.API_BASE_URL

  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
    if (originalApiBaseUrl === undefined) {
      delete process.env.API_BASE_URL
    } else {
      process.env.API_BASE_URL = originalApiBaseUrl
    }
  })

  it('fetches meta without Data Cache so admin settings apply immediately', async () => {
    process.env.API_BASE_URL = 'https://api.example.test'
    const { getMetaBundle } = await import('./index')
    const meta = {
      tickers: [],
      strategyTypes: [],
      enums: {},
    }
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(meta))

    await expect(getMetaBundle()).resolves.toEqual(meta)

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/api/meta',
      { cache: 'no-store' },
    )
  })

  it('throws ApiError when fetch fails', async () => {
    process.env.API_BASE_URL = 'https://api.example.test'
    const { getMetaBundle } = await import('./index')
    const { ApiError } = await import('@shared/api/errors')
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 500 }))

    let caught: unknown
    try {
      await getMetaBundle()
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(ApiError)
    expect(caught).toMatchObject({ status: 500 })
  })

  describe('조회가 실패하면', () => {
    const meta = { tickers: [], strategyTypes: [], enums: {} }

    it('10분 안에 받은 값이 있으면 그 값으로 버틴다', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      process.env.API_BASE_URL = 'https://api.example.test'
      const { getMetaBundle } = await import('./index')
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(meta))
      await getMetaBundle()

      vi.setSystemTime(Date.now() + 9 * 60_000)
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }))
      await expect(getMetaBundle()).resolves.toEqual(meta)
      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'))
      await expect(getMetaBundle()).resolves.toEqual(meta)
      vi.useRealTimers()
    })

    it('받은 값이 10분을 넘었으면 오류를 그대로 던진다', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      process.env.API_BASE_URL = 'https://api.example.test'
      const { getMetaBundle } = await import('./index')
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(meta))
      await getMetaBundle()

      vi.setSystemTime(Date.now() + 11 * 60_000)
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }))
      await expect(getMetaBundle()).rejects.toMatchObject({ status: 503 })
      vi.useRealTimers()
    })
  })
})
