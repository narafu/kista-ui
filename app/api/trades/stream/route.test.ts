import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { undiciFetchMock, shutdown } = vi.hoisted(() => ({ undiciFetchMock: vi.fn(), shutdown: { controller: new AbortController() } }))
vi.mock('undici', () => ({ Agent: vi.fn(), fetch: undiciFetchMock }))
vi.mock('@shared/lib/proxy/shutdownSignal', () => ({ shutdownSignal: () => shutdown.controller.signal }))
vi.mock('@shared/lib/auth/token', () => ({ getAuthToken: vi.fn().mockResolvedValue('at-1') }))

const request = (signal?: AbortSignal) => new NextRequest('http://localhost:3000/api/trades/stream', { signal })

describe('/api/trades/stream GET', () => {
  beforeEach(() => vi.stubEnv('API_BASE_URL', 'http://api.test'))
  afterEach(() => {
    shutdown.controller = new AbortController()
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

  it('서버가 내려가면(SIGTERM) 열린 스트림을 끊는다 — 옛 컨테이너가 정지 유예를 다 채우지 않게', async () => {
    // undici처럼 signal이 abort되면 본문 스트림을 오류로 끝낸다
    undiciFetchMock.mockImplementation((_url: string, init: { signal: AbortSignal }) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: hi\n\n'))
          init.signal.addEventListener('abort', () => controller.error(init.signal.reason))
        },
      })
      return Promise.resolve(new Response(body, { status: 200 }))
    })

    const { GET } = await import('./route')
    const res = await GET(request())
    const reader = res.body!.getReader()
    expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: hi\n\n')

    shutdown.controller.abort(new Error('server shutting down'))

    // 오류가 아니라 정상 종료로 끝난다 — Next.js가 파이프 오류를 남기지 않게
    await expect(reader.read()).resolves.toEqual({ done: true, value: undefined })
  })

  it('서버 종료가 아닌 업스트림 오류는 그대로 오류로 전한다', async () => {
    undiciFetchMock.mockResolvedValue(new Response(new ReadableStream({ start: (c) => c.error(new Error('upstream reset')) }), { status: 200 }))

    const { GET } = await import('./route')
    const res = await GET(request())

    await expect(res.body!.getReader().read()).rejects.toThrow('upstream reset')
  })

  it('종료 중에 연결이 실패하면 오류 로그 없이 503을 돌려준다', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    shutdown.controller.abort()
    undiciFetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'))

    const { GET } = await import('./route')
    const res = await GET(request())

    expect(res.status).toBe(503)
    expect(consoleError).not.toHaveBeenCalled()
  })
})
