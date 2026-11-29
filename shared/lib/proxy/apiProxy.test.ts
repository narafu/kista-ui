import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { getAuthToken } from '@shared/lib/auth/token'
import { apiProxy } from './apiProxy'

vi.mock('@shared/lib/auth/token', () => ({
  getAuthToken: vi.fn(),
}))

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

// Next 라우터가 auth/*·trades/stream·health 밖의 /api/** 요청을 app/api/[[...path]]로 보낸다
function dispatch(method: Method, path: string, body?: string): Promise<Response> {
  return apiProxy(new NextRequest(`https://kista.test${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body,
  }))
}

const API = 'https://kista-api.test'
const TRADING = 'https://kista-trading.test'
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('API_BASE_URL', API)
  vi.stubEnv('TRADING_API_BASE_URL', TRADING)
  vi.mocked(getAuthToken).mockResolvedValue('test-token')
  fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
    init.method === 'DELETE' || String(_url).includes('/fcm/') ? new Response(null, { status: 204 }) : Response.json({ ok: true }))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

// [메서드, 경로, 업스트림 base, Bearer 부착 여부]
const ROUTED: [Method, string, string, boolean][] = [
  ['GET', '/api/accounts', TRADING, true],
  ['POST', '/api/accounts/a1/strategies', TRADING, true],
  ['DELETE', '/api/accounts/a1', TRADING, true],
  ['GET', '/api/admin/users?status=PENDING', API, true],
  ['PUT', '/api/admin/settings', API, true],
  ['GET', '/api/backtest?ticker=TQQQ', TRADING, true],
  ['POST', '/api/client-errors', API, false],
  ['GET', '/api/daily-trades?from=2026-07-13&to=2026-07-14', TRADING, true],
  ['POST', '/api/fcm/tokens', API, true],
  ['GET', '/api/finance/transactions?cursor=abc', API, true],
  ['PATCH', '/api/finance/transactions/t1/share', API, true],
  ['GET', '/api/market/holidays', API, false],
  ['GET', '/api/orders', TRADING, true],
  ['DELETE', '/api/orders/o1', TRADING, true],
  ['GET', '/api/settings/notification', API, true],
  ['POST', '/api/settings/telegram', API, true],
  ['GET', '/api/stats/summary', TRADING, true],
  ['GET', '/api/stats/housing-benchmark?scope=STRATEGY&strategyId=strategy-1&regionCode=1100000000&from=2021-07-01&to=2026-07-01', API, true],
  ['GET', '/api/stats/housing-benchmark/etf-series?region=11', API, true],
  ['GET', '/api/trading-cycles/c1', TRADING, true],
  ['POST', '/api/trading-cycles/c1/pause', TRADING, true],
]

describe('단일 프록시 — 경로별 업스트림·인증', () => {
  it.each(ROUTED)('%s %s → %s (Bearer %s)', async (method, path, base, auth) => {
    const body = method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify({ a: 1 })
    const response = await dispatch(method, path, body)

    expect(response.status).toBeLessThan(300)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${base}${path}`)
    expect(init.method).toBe(method)
    expect((init.headers as Record<string, string>).Authorization).toBe(auth ? 'Bearer test-token' : undefined)
    if (body) expect(init.body).toBe(body)
  })

  it.each(ROUTED.filter(([, , , auth]) => auth))('%s %s — 토큰이 없으면 업스트림 호출 없이 401', async (method, path) => {
    vi.mocked(getAuthToken).mockResolvedValue(undefined)
    const response = await dispatch(method, path, method === 'GET' || method === 'DELETE' ? undefined : '{}')

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'Unauthorized' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([['GET', '/api/market/fear-greed'], ['POST', '/api/client-errors']] as const)('공개 경로 %s %s는 쿠키 토큰을 읽지 않는다', async (method, path) => {
    await dispatch(method, path, method === 'POST' ? '{}' : undefined)
    expect(getAuthToken).not.toHaveBeenCalled()
  })

  it.each([
    ['GET', '/api/internal/jobs'],
    ['GET', '/api/auth/unknown'],
    ['GET', '/api/trades/other'],
    ['GET', '/api/accountsx'],
    ['GET', '/api/fcm'],
  ] as const)('표에 없는 경로 %s %s는 업스트림으로 보내지 않고 404', async (method, path) => {
    const response = await dispatch(method, path)
    expect(response.status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['POST', '/api/market/holidays'],
    ['PUT', '/api/orders/o1'],
    ['POST', '/api/stats/summary'],
    ['DELETE', '/api/backtest'],
    ['GET', '/api/client-errors'],
    ['GET', '/api/fcm/tokens'],
    ['DELETE', '/api/fcm/tokens'],
    ['POST', '/api/fcm/tokens/t1'],
  ] as const)('허용하지 않은 메서드 %s %s는 업스트림으로 보내지 않고 405', async (method, path) => {
    const response = await dispatch(method, path, method === 'GET' || method === 'DELETE' ? undefined : '{}')
    expect(response.status).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const)('관리자 %s 응답은 no-store', async (method) => {
    const response = await dispatch(method, '/api/admin/users', method === 'GET' || method === 'DELETE' ? undefined : '{}')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('토큰 없는 관리자 401도 no-store', async () => {
    vi.mocked(getAuthToken).mockResolvedValue(undefined)
    const response = await dispatch('GET', '/api/admin/users')
    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('관리자 오류 응답도 no-store', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ detail: '권한 없음' }, { status: 403 }))
    const response = await dispatch('GET', '/api/admin/users')
    expect(response.status).toBe(403)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('FCM 토큰 삭제는 인코딩된 토큰을 그대로 업스트림에 싣고 204를 돌려준다', async () => {
    const token = 'eXy1:APA91b_DEF-2'
    const response = await dispatch('DELETE', `/api/fcm/tokens/${encodeURIComponent(token)}`)

    expect(response.status).toBe(204)
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/fcm/tokens/${encodeURIComponent(token)}`)
  })

  it('4xx 본문은 그대로 전달한다(clientFetch가 TOKEN_BLACKLISTED를 읽는다)', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'TOKEN_BLACKLISTED' }, { status: 401 }))
    const response = await dispatch('GET', '/api/finance/accounts')
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ error: 'TOKEN_BLACKLISTED' })
  })

  it.each([
    '/api/finance/..;/internal/jobs',
    '/api/finance;x=1/accounts',
    '/api/finance/a%2e%2e/x',
    '/api/finance/x%3Bjsessionid=1/accounts',
    '/api/finance/a%252e%252e/x',
    '/api/finance/a%00b',
    '/api/finance%2F..%2Finternal',
    '/api/finance/a%5c..%5cinternal',
    '/api/finance//accounts',
  ])('경로 해석이 갈릴 수 있는 %s는 업스트림으로 보내지 않고 404', async (path) => {
    const request = new NextRequest(new URL(`https://kista.test${path}`))
    // URL 파서가 접지 않고 그대로 남는 경로여야 isSafePath를 실제로 검사한다
    expect(request.nextUrl.pathname).toBe(path)
    const response = await apiProxy(request)
    expect(response.status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('JSON이 아닌 2xx 본문은 넘기지 않고 502로 숨긴다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockResolvedValueOnce(new Response('<script>alert(1)</script>', { status: 200, headers: { 'Content-Type': 'text/html' } }))
    const response = await dispatch('GET', '/api/finance/accounts')
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: 'Failed' })
  })

  it('본문 없는 200은 파싱 예외 없이 빈 응답으로 넘긴다', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }))
    const response = await dispatch('POST', '/api/settings/telegram', '{}')
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('')
  })

  it('업스트림 실패 로그에 경로 값(FCM 토큰)을 남기지 않는다', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'))
    await dispatch('DELETE', '/api/fcm/tokens/secret-token')
    expect(String(error.mock.calls[0][0])).not.toContain('secret-token')
  })

  it('5xx 본문은 숨긴다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockResolvedValueOnce(new Response('java.lang.IllegalStateException at 10.0.0.1', { status: 500 }))
    const response = await dispatch('GET', '/api/accounts')
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Failed' })
  })

  it('업스트림 연결 실패는 502로 알리고 내부 정보를 싣지 않는다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed: ECONNREFUSED 10.0.0.1'))
    const response = await dispatch('GET', '/api/daily-trades')
    expect(response.status).toBe(502)
    expect(await response.json()).toEqual({ error: 'Failed' })
  })
})
