import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { undiciFetchMock } = vi.hoisted(() => ({ undiciFetchMock: vi.fn() }))
vi.mock('undici', () => ({ Agent: vi.fn(), fetch: undiciFetchMock }))
vi.mock('@shared/lib/auth/token', () => ({ getAuthToken: vi.fn().mockResolvedValue('at-1') }))

const request = (signal?: AbortSignal) => new NextRequest('http://localhost:3000/api/trades/stream', { signal })

describe('/api/trades/stream GET', () => {
  beforeEach(() => vi.stubEnv('API_BASE_URL', 'http://api.test'))
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    undiciFetchMock.mockReset()
  })

  it('업스트림 연결이 실패하면 처리되지 않은 예외 대신 502를 돌려준다', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new TypeError('fetch failed', { cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) })
    undiciFetchMock.mockRejectedValue(failure)

    const { GET } = await import('./route')
    const res = await GET(request())

    expect(res.status).toBe(502)
    // cause가 남도록 error 객체를 그대로 넘긴다
    expect(consoleError).toHaveBeenCalledWith('[trades/stream] upstream connect failed:', failure)
  })

  it('브라우저가 먼저 끊은 연결 실패는 로그를 남기지 않는다', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const controller = new AbortController()
    controller.abort()
    undiciFetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'))

    const { GET } = await import('./route')
    const res = await GET(request(controller.signal))

    expect(res.status).toBe(502)
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('업스트림 스트림은 그대로 SSE로 중계한다', async () => {
    undiciFetchMock.mockResolvedValue(new Response('data: hi\n\n', { status: 200 }))

    const { GET } = await import('./route')
    const res = await GET(request())

    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('text/event-stream')
    expect(await res.text()).toBe('data: hi\n\n')
  })

  it.each([
    [401, { error: 'TOKEN_STALE_ROLE' }, 'TOKEN_STALE_ROLE'],
    [401, { error: 'TOKEN_BLACKLISTED' }, 'unauthorized'],
    [403, null, 'unauthorized'],
  ])('업스트림 %i %j는 auth-error(%s)로 알린다', async (status, body, reason) => {
    undiciFetchMock.mockResolvedValue(new Response(body && JSON.stringify(body), { status }))

    const { GET } = await import('./route')
    const res = await GET(request())

    expect(res.status).toBe(200)
    expect(await res.text()).toBe(`event: auth-error\ndata: ${reason}\n\n`)
  })
})
