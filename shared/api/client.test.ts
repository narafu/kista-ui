import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi, apiError } from '@testing/mockApi'
import { ApiError } from '@shared/api/errors'
import { fetchWithSession } from '@shared/lib/auth/browserSession'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { $api, api, createServerApi } from './client'

const json = (status: number, body: unknown) => Response.json(body, { status })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

// 선행 테스트(02 보정 절): mockApi로 등록한 응답이 $api 호출에 온다 — 클라이언트가 fetch를 호출 시점에 읽는다
describe('$api + mockApi', () => {
  it('mockApi 응답이 $api.queryOptions의 queryFn으로 온다', async () => {
    const { requests } = mockApi({ 'GET /api/auth/me': { id: 'u1', nickname: 'n' } as never })
    const data = await createQueryClient().fetchQuery($api.queryOptions('get', '/api/auth/me'))
    expect(data).toMatchObject({ id: 'u1' })
    expect(requests).toHaveLength(1)
  })

  it('실패 응답은 서버 본문을 담은 ApiError로 던진다', async () => {
    mockApi({ 'GET /api/auth/me': apiError(409, { detail: '충돌' }) })
    const err = await createQueryClient().fetchQuery($api.queryOptions('get', '/api/auth/me')).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ status: 409, body: { detail: '충돌' } })
  })
})

// 브라우저 전송의 401 규칙(선행 테스트 2): 갱신 1회 → 재시도, 거절 → 로그아웃, 알 수 없음 → 503, 동시 401 단일화
describe('브라우저 전송의 401 처리', () => {
  function route(handlers: Record<string, () => Response | Promise<Response>>) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init)
      const key = `${req.method} ${new URL(req.url).pathname}`
      const handler = handlers[key]
      if (!handler) throw new Error(`unexpected ${key}`)
      return handler()
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }
  const callsTo = (fetchMock: ReturnType<typeof route>, path: string) =>
    fetchMock.mock.calls.filter(([input]) => (input instanceof Request ? new URL(input.url).pathname : String(input)) === path)

  it('401이면 갱신 한 번 뒤 원 요청을 본문째 다시 보낸다', async () => {
    let first = true
    const bodies: string[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (!(input instanceof Request)) return json(200, {}) // refresh
      bodies.push(await input.text())
      if (first) { first = false; return json(401, {}) }
      return json(200, { ok: true })
    })
    vi.stubGlobal('fetch', fetchMock)
    const { data } = await api.PATCH('/api/settings/nickname', { body: { nickname: '새 이름' } as never })
    expect(data).toEqual({ ok: true })
    expect(bodies).toEqual([JSON.stringify({ nickname: '새 이름' }), JSON.stringify({ nickname: '새 이름' })])
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/refresh', { method: 'POST' })
  })

  it('갱신이 거절되면 로그아웃하고 이동한다(블랙리스트 사유 전달)', async () => {
    vi.stubGlobal('location', { href: '', origin: 'http://localhost' })
    const fetchMock = route({
      'GET /api/auth/me': () => json(401, { error: 'TOKEN_BLACKLISTED' }),
      'POST /api/auth/refresh': () => json(401, {}),
      'POST /api/auth/logout': () => json(200, {}),
    })
    void api.GET('/api/auth/me') // logout은 resolve되지 않는다
    await vi.waitFor(() => expect(window.location.href).toBe('/dashboard?error=token_blacklisted'))
    expect(callsTo(fetchMock, '/api/auth/logout')).toHaveLength(1)
  })

  it('세션이 만료돼 자동으로 로그아웃되면 대시보드가 이유를 알리게 한다', async () => {
    vi.stubGlobal('location', { href: '', origin: 'http://localhost' })
    route({
      'GET /api/auth/me': () => json(401, {}),
      'POST /api/auth/refresh': () => json(401, {}),
      'POST /api/auth/logout': () => json(200, {}),
    })
    void api.GET('/api/auth/me')
    await vi.waitFor(() => expect(window.location.href).toBe('/dashboard?error=session_expired'))
  })

  it('상태·역할 변경으로 거절된 AT는 갱신·재시도 뒤 화면을 다시 불러 proxy가 새 클레임으로 가르게 한다', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { href: '', origin: 'http://localhost', reload })
    let refreshed = false
    route({
      'GET /api/auth/me': () => (refreshed ? json(200, { status: 'REJECTED' }) : json(401, { error: 'TOKEN_STALE_ROLE' })),
      'POST /api/auth/refresh': () => { refreshed = true; return json(200, {}) },
    })
    await expect(api.GET('/api/auth/me')).resolves.toMatchObject({ data: { status: 'REJECTED' } })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('쓰기 재시도는 상태·역할 변경 거절이어도 화면을 다시 부르지 않는다(성공 처리가 끊기지 않게)', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { href: '', origin: 'http://localhost', reload })
    let refreshed = false
    route({
      'PATCH /api/settings/nickname': () => (refreshed ? json(200, {}) : json(401, { error: 'TOKEN_STALE_ROLE' })),
      'POST /api/auth/refresh': () => { refreshed = true; return json(200, {}) },
    })
    await api.PATCH('/api/settings/nickname', { body: { nickname: 'x' } as never })
    expect(reload).not.toHaveBeenCalled()
  })

  it('만료로 거절된 AT는 갱신·재시도만 하고 화면을 다시 부르지 않는다', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { href: '', origin: 'http://localhost', reload })
    let refreshed = false
    route({
      'GET /api/auth/me': () => (refreshed ? json(200, {}) : json(401, { error: 'TOKEN_EXPIRED' })),
      'POST /api/auth/refresh': () => { refreshed = true; return json(200, {}) },
    })
    await api.GET('/api/auth/me')
    expect(reload).not.toHaveBeenCalled()
  })

  it('갱신 결과를 알 수 없으면 로그아웃하지 않고 503 ApiError', async () => {
    const fetchMock = route({
      'GET /api/auth/me': () => json(401, {}),
      'POST /api/auth/refresh': () => json(503, {}),
    })
    await expect(api.GET('/api/auth/me')).rejects.toMatchObject({ status: 503 })
    expect(callsTo(fetchMock, '/api/auth/logout')).toHaveLength(0)
  })

  it('403은 갱신하지 않고 ApiError로 던진다', async () => {
    const fetchMock = route({ 'GET /api/auth/me': () => json(403, { detail: '권한 없음' }) })
    await expect(api.GET('/api/auth/me')).rejects.toMatchObject({ status: 403 })
    expect(callsTo(fetchMock, '/api/auth/refresh')).toHaveLength(0)
  })

  it('빈 본문 5xx도 실패다(openapi-fetch 기본은 성공으로 넘긴다)', async () => {
    route({ 'GET /api/auth/me': () => new Response(null, { status: 502 }) })
    await expect(api.GET('/api/auth/me')).rejects.toMatchObject({ status: 502, body: null })
  })

  it('$api 두 건과 fetchWithSession 직접 호출의 동시 401은 갱신을 한 번만 보낸다', async () => {
    let refreshed = false
    const fetchMock = route({
      'GET /api/auth/me': () => json(refreshed ? 200 : 401, {}),
      'POST /api/auth/refresh': async () => { await new Promise((r) => setTimeout(r, 10)); refreshed = true; return json(200, {}) },
    })
    await Promise.all([api.GET('/api/auth/me'), api.GET('/api/auth/me'), fetchWithSession(() => globalThis.fetch('/api/auth/me'))])
    expect(callsTo(fetchMock, '/api/auth/refresh')).toHaveLength(1)
  })
})

describe('createServerApi', () => {
  it('API_BASE_URL로 Bearer를 붙여 보내고 Data Cache를 쓰지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = vi.fn(async (_req: Request, _init?: RequestInit) => json(200, {}))
    vi.stubGlobal('fetch', fetchMock)
    await createQueryClient().fetchQuery(createServerApi('at-1').queryOptions('get', '/api/auth/me'))
    const [req, init] = fetchMock.mock.calls[0]
    expect(req.url).toBe('https://kista-api.test/api/auth/me')
    expect(req.headers.get('Authorization')).toBe('Bearer at-1')
    expect(init).toEqual({ cache: 'no-store' })
  })

  it('공개 경로에는 토큰을 붙이지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = vi.fn(async (_req: Request) => json(200, []))
    vi.stubGlobal('fetch', fetchMock)
    await createQueryClient().fetchQuery(createServerApi('expired-at').queryOptions('get', '/api/market/holidays', { params: { query: { year: 2026, month: 11 } } } as never))
    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBeNull()
  })

  it('API_BASE_URL에 경로 접두가 있어도 공개 판정은 템플릿 경로로 한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://gw.test/kista')
    const fetchMock = vi.fn(async (_req: Request) => json(200, []))
    vi.stubGlobal('fetch', fetchMock)
    await createQueryClient().fetchQuery(createServerApi('expired-at').queryOptions('get', '/api/market/holidays', { params: { query: { year: 2026, month: 11 } } } as never))
    expect(fetchMock.mock.calls[0][0].url).toBe('https://gw.test/kista/api/market/holidays?year=2026&month=11')
    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBeNull()
  })

  it('서버와 브라우저 클라이언트가 같은 키를 만든다(hydration 공유)', () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    expect(createServerApi('at').queryOptions('get', '/api/auth/me').queryKey).toEqual($api.queryOptions('get', '/api/auth/me').queryKey)
  })
})
