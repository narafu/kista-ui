import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { getAuthToken } from '@shared/lib/auth/token'
import { apiProxy } from './apiProxy'

vi.mock('@shared/lib/auth/token', () => ({
  getAuthToken: vi.fn(),
}))

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

// Next 라우터가 auth/{logout,me,refresh}·trades/stream·health 밖의 /api/** 요청을 app/api/[[...path]]로 보낸다
function dispatch(method: Method, path: string, body?: string): Promise<Response> {
  return apiProxy(new NextRequest(`https://kista.test${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body,
  }))
}

const API = 'https://kista-api.test'
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('API_BASE_URL', API)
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
  ['GET', '/api/accounts', API, true],
  ['POST', '/api/auth/approval-requests', API, true],
  ['POST', '/api/accounts/a1/strategies', API, true],
  ['DELETE', '/api/accounts/a1', API, true],
  ['GET', '/api/admin/users?status=PENDING', API, true],
  ['PUT', '/api/admin/settings', API, true],
  ['GET', '/api/backtest?ticker=TQQQ', API, true],
  ['POST', '/api/backtest/dca', API, true],
  ['GET', '/api/backtest/dca/coverage', API, true],
  ['POST', '/api/client-errors', API, false],
  ['GET', '/api/daily-trades?from=2026-07-13&to=2026-07-14', API, true],
  ['POST', '/api/fcm/installations', API, true],
  ['DELETE', '/api/fcm/installations/f1', API, true],
  ['POST', '/api/fcm/tokens', API, true],
  ['GET', '/api/finance/transactions?cursor=abc', API, true],
  ['PATCH', '/api/finance/transactions/t1/share', API, true],
  ['GET', '/api/market/holidays', API, false],
  ['GET', '/api/orders', API, true],
  ['DELETE', '/api/orders/o1', API, true],
  ['GET', '/api/settings/notification', API, true],
  ['POST', '/api/settings/telegram', API, true],
  ['GET', '/api/stats/summary', API, true],
  ['GET', '/api/stats/housing-benchmark?scope=STRATEGY&strategyId=strategy-1&regionCode=1100000000&from=2021-07-01&to=2026-07-01', API, true],
  ['GET', '/api/stats/housing-benchmark/etf-series?region=11', API, true],
  ['GET', '/api/trading-cycles/c1', API, true],
  ['POST', '/api/trading-cycles/c1/pause', API, true],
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

  // 로그인 없이 받는 경로라 본문을 다 읽기 전에 끊는다
  describe('오류 리포트 본문 상한(32KB)', () => {
    const LIMIT = 32 * 1024
    const post = (body: BodyInit, headers?: Record<string, string>) =>
      apiProxy(new NextRequest('https://kista.test/api/client-errors', { method: 'POST', headers, body, duplex: 'half' }))

    it('상한까지는 한글을 포함해 그대로 넘긴다', async () => {
      const body = '가'.repeat(100) + 'a'.repeat(LIMIT - 300)
      expect((await post(body)).status).toBe(200)
      expect(fetchMock.mock.calls[0][1].body).toBe(body)
    })

    it('글자 수가 아니라 바이트로 세어 1바이트라도 넘으면 413', async () => {
      expect((await post('가'.repeat(100) + 'a'.repeat(LIMIT - 299))).status).toBe(413)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('Content-Length가 상한을 넘으면 본문을 읽지 않고 413', async () => {
      const pull = vi.fn((c: ReadableStreamDefaultController) => c.close())
      const response = await post(new ReadableStream({ pull }, { highWaterMark: 0 }), { 'Content-Length': String(LIMIT + 1) })
      expect(response.status).toBe(413)
      expect(pull).not.toHaveBeenCalled()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('Content-Length가 없으면 상한을 넘는 순간 읽기를 멈추고 413', async () => {
      // 끝이 있는 본문이어야 상한이 사라졌을 때 멈추지 않고 실패한다
      let left = 10
      const pull = vi.fn((c: ReadableStreamDefaultController) => (left-- > 0 ? c.enqueue(new Uint8Array(LIMIT / 2)) : c.close()))
      const cancel = vi.fn()
      const response = await post(new ReadableStream({ pull, cancel }, { highWaterMark: 0 }))
      expect(response.status).toBe(413)
      expect(pull).toHaveBeenCalledTimes(3)
      expect(cancel).toHaveBeenCalled()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('다른 경로에는 상한이 없다', async () => {
      expect((await dispatch('POST', '/api/finance/transactions/bulk', 'a'.repeat(LIMIT + 1))).status).toBe(200)
    })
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
    ['GET', '/api/backtest/dca'],
    ['GET', '/api/client-errors'],
    ['GET', '/api/fcm/tokens'],
    ['DELETE', '/api/fcm/tokens'],
    ['DELETE', '/api/fcm/installations'],
    ['POST', '/api/fcm/installations/f1'],
    ['POST', '/api/fcm/tokens/t1'],
  ] as const)('허용하지 않은 메서드 %s %s는 업스트림으로 보내지 않고 405', async (method, path) => {
    const response = await dispatch(method, path, method === 'GET' || method === 'DELETE' ? undefined : '{}')
    expect(response.status).toBe(405)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // 개인 응답은 브라우저 캐시에 남기지 않는다 — 공개 경로만 예외다
  it.each([
    ['GET', '/api/accounts'],
    ['GET', '/api/finance/accounts'],
    ['GET', '/api/stats/summary'],
    ['POST', '/api/finance/accounts'],
    ['DELETE', '/api/orders/o1'],
    ['GET', '/api/admin/users'],
  ] as const)('로그인이 필요한 %s %s 응답은 no-store', async (method, path) => {
    const response = await dispatch(method, path, method === 'POST' ? '{}' : undefined)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('CSV 내보내기도 no-store', async () => {
    fetchMock.mockResolvedValueOnce(new Response('a,b', { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename=a.csv' } }))
    const response = await dispatch('GET', '/api/finance/transactions/export')
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('토큰 없는 401과 업스트림 오류 응답도 no-store', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ detail: '권한 없음' }, { status: 403 }))
    const forbidden = await dispatch('GET', '/api/accounts')
    expect(forbidden.status).toBe(403)
    expect(forbidden.headers.get('cache-control')).toBe('no-store')

    vi.mocked(getAuthToken).mockResolvedValue(undefined)
    const unauthorized = await dispatch('GET', '/api/accounts')
    expect(unauthorized.status).toBe(401)
    expect(unauthorized.headers.get('cache-control')).toBe('no-store')
  })

  it('공개 시세 응답에는 붙이지 않는다', async () => {
    const response = await dispatch('GET', '/api/market/holidays')
    expect(response.headers.get('cache-control')).toBeNull()
  })

  it('FCM 토큰 삭제는 인코딩된 토큰을 그대로 업스트림에 싣고 204를 돌려준다', async () => {
    const token = 'eXy1:APA91b_DEF-2'
    const response = await dispatch('DELETE', `/api/fcm/tokens/${encodeURIComponent(token)}`)

    expect(response.status).toBe(204)
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/fcm/tokens/${encodeURIComponent(token)}`)
  })

  it('4xx 본문은 그대로 전달한다(fetchWithSession이 TOKEN_BLACKLISTED를 읽는다)', async () => {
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

  describe('CSV 내보내기', () => {
    const BOM_CSV = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('거래일,금액\r\n')])
    const csv = (headers: Record<string, string>) => new Response(BOM_CSV, { status: 200, headers })

    it.each(['/api/finance/transactions/export?from=2026-11-01&to=2026-11-30', '/api/finance/asset-snapshots/export?month=2026-11'])(
      '%s — 첨부 CSV는 BOM 바이트와 파일 이름 헤더를 그대로 넘긴다', async (path) => {
        fetchMock.mockResolvedValueOnce(csv({ 'Content-Type': 'text/csv;charset=UTF-8', 'Content-Disposition': 'attachment; filename="f.csv"' }))
        const response = await dispatch('GET', path)
        expect(fetchMock.mock.calls[0][0]).toBe(`${API}${path}`)
        expect(response.status).toBe(200)
        expect(response.headers.get('content-disposition')).toBe('attachment; filename="f.csv"')
        expect(response.headers.get('content-type')).toBe('text/csv;charset=UTF-8')
        expect(response.headers.get('x-content-type-options')).toBe('nosniff')
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(BOM_CSV)
      })

    it.each([
      ['첨부가 아닌 CSV', { 'Content-Type': 'text/csv' }],
      ['첨부 HTML', { 'Content-Type': 'text/html', 'Content-Disposition': 'attachment; filename="f.csv"' }],
    ])('%s는 502로 숨긴다', async (_, headers) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      fetchMock.mockResolvedValueOnce(csv(headers))
      const response = await dispatch('GET', '/api/finance/transactions/export')
      expect(response.status).toBe(502)
    })

    it('다른 가계부 경로의 CSV는 여전히 502다', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      fetchMock.mockResolvedValueOnce(csv({ 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment' }))
      const response = await dispatch('GET', '/api/finance/transactions')
      expect(response.status).toBe(502)
    })

    it('내보내기 경로는 GET만 받는다', async () => {
      const response = await dispatch('POST', '/api/finance/transactions/export', '{}')
      expect(response.status).toBe(405)
    })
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

describe('단일 프록시 — 출처 확인', () => {
  it('다른 사이트에서 온 쓰기 요청은 업스트림에 보내지 않고 403으로 막는다', async () => {
    const res = await apiProxy(new NextRequest('https://kista.test/api/accounts/a1', {
      method: 'DELETE',
      headers: { 'sec-fetch-site': 'cross-site' },
    }))

    expect(res.status).toBe(403)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('같은 출처 쓰기 요청은 그대로 전달한다', async () => {
    const res = await apiProxy(new NextRequest('https://kista.test/api/accounts/a1', {
      method: 'DELETE',
      headers: { 'sec-fetch-site': 'same-origin' },
    }))

    expect(res.status).toBe(204)
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
