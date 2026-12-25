import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from './route'

const STATE = 'Zm9vYmFyYmF6cXV4cXV1eGNvcmdlZ3JhdWx0Z2FycGx5'

// app/auth/login이 넣은 state 쿠키 — next는 로그인 뒤 돌아갈 경로
const stateCookie = (state: string, next = '') => `kista-kakao-state=${state}.${encodeURIComponent(next)}`

function makeRequest(query: string, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost:3000/auth/callback${query}`, {
    headers: { host: 'localhost:3000', ...(cookie ? { cookie } : {}) },
  })
}

// 이 브라우저가 시작한 로그인: 쿠키의 state와 카카오가 돌려준 state가 같다
function startedRequest(next?: string): NextRequest {
  return makeRequest(`?code=abc&state=${STATE}`, stateCookie(STATE, next))
}

function stubKakaoCallback(status: string) {
  return vi.fn(async () =>
    new Response(JSON.stringify({ accessToken: 'at-1', user: { status } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

function expectStateCookieCleared(res: Response) {
  expect(res.headers.getSetCookie()).toContain('kista-kakao-state=; Path=/auth/callback; Max-Age=0; SameSite=Lax; HttpOnly')
}

describe('/auth/callback GET', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('code가 없으면 /login?error=no_code로 보낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const res = await GET(makeRequest(''))
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('error')).toBe('no_code')
    expectStateCookieCleared(res)
  })

  it('code가 없어도(로그인 취소) 쿠키의 next를 /login?next=...로 넘겨 재시도 시 원래 목적지를 보존한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const res = await GET(makeRequest(`?error=access_denied&state=${STATE}`, stateCookie(STATE, '/accounts/new')))
    const location = new URL(res.headers.get('location')!)
    expect(location.searchParams.get('error')).toBe('cancelled')
    expect(location.searchParams.get('next')).toBe('/accounts/new')
    expectStateCookieCleared(res)
  })

  describe('로그인 CSRF 방지 — state가 맞지 않으면 api를 부르지 않고 거부한다', () => {
    it.each([
      ['쿠키가 없다(다른 브라우저가 시작한 로그인)', `?code=abc&state=${STATE}`, undefined],
      ['카카오가 돌려준 state가 없다', '?code=abc', stateCookie(STATE)],
      ['state가 다르다', '?code=abc&state=attacker-state', stateCookie(STATE)],
      ['예전 방식처럼 state에 경로가 실려 왔다', '?code=abc&state=%2Faccounts%2Fnew', undefined],
      ['쿠키 형식이 깨졌다', `?code=abc&state=${STATE}`, `kista-kakao-state=${STATE}`],
    ])('%s', async (_, query, cookie) => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      const fetchMock = stubKakaoCallback('ACTIVE')
      vi.stubGlobal('fetch', fetchMock)
      const res = await GET(makeRequest(query, cookie))
      const location = new URL(res.headers.get('location')!)
      expect(location.pathname).toBe('/login')
      expect(location.searchParams.get('error')).toBe('state_mismatch')
      expect(fetchMock).not.toHaveBeenCalled()
      expect(res.headers.getSetCookie().some((c) => c.startsWith('kista-token='))).toBe(false)
      expectStateCookieCleared(res)
    })
  })

  it('state가 맞으면 code와 공개 주소 기준 redirect_uri로 api를 부르고, state 쿠키를 지운다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubKakaoCallback('ACTIVE')
    vi.stubGlobal('fetch', fetchMock)
    const res = await GET(startedRequest())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://kista-api.test/api/auth/kakao/callback')
    // api 계약은 그대로다 — state는 api로 보내지 않는다
    expect(JSON.parse(init.body as string)).toEqual({ code: 'abc', redirectUri: 'http://localhost:3000/auth/callback' })
    expect(res.headers.getSetCookie().some((c) => c.startsWith('kista-token=at-1'))).toBe(true)
    expectStateCookieCleared(res)
  })

  // kista-api가 다시 로그인한 브라우저의 옛 세션만 끝내려면 들고 있던 RT가 필요하다
  it('이미 로그인 쿠키(RT)가 있으면 api에 함께 넘긴다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubKakaoCallback('ACTIVE')
    vi.stubGlobal('fetch', fetchMock)
    await GET(makeRequest(`?code=abc&state=${STATE}`, `${stateCookie(STATE)}; refresh_token=old-rt; kista-token=old-at`))
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(new Headers(init.headers).get('cookie')).toBe('refresh_token=old-rt')
  })

  it('RT 쿠키 값이 깨졌으면 넘기지 않고 로그인을 끝낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    // 실제 fetch처럼 헤더에 담을 수 없는 문자면 TypeError를 던진다
    const ok = stubKakaoCallback('ACTIVE')
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { new Headers(init.headers); return ok() }))
    const res = await GET(makeRequest(`?code=abc&state=${STATE}`, `${stateCookie(STATE)}; refresh_token=%E2%82%AC`))
    expect(new URL(res.headers.get('location')!).pathname).toBe('/dashboard')
  })

  it('RT 쿠키가 없으면 Cookie 헤더를 보내지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubKakaoCallback('ACTIVE')
    vi.stubGlobal('fetch', fetchMock)
    await GET(startedRequest())
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(new Headers(init.headers).has('cookie')).toBe(false)
  })

  it('ACTIVE + 쿠키의 next가 안전하면 /dashboard 대신 그 경로로 리다이렉트한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', stubKakaoCallback('ACTIVE'))
    const res = await GET(startedRequest('/accounts/new'))
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/accounts/new')
  })

  it('ACTIVE + next 없으면 /dashboard로 리다이렉트한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', stubKakaoCallback('ACTIVE'))
    const res = await GET(startedRequest())
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/dashboard')
  })

  // 쿠키는 로그인 시작이 검증한 값만 넣지만, 콜백도 단독으로 오픈 리다이렉트를 막는다 — safeRedirectPath 회귀 테스트 참고
  it.each([
    ['외부 도메인', 'https://evil.com'],
    ['dot-segment로 //evil.com이 되는 경로', '/.//evil.com'],
  ])('ACTIVE + %s를 가리키는 next는 /dashboard로 대체된다', async (_, next) => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', stubKakaoCallback('ACTIVE'))
    const res = await GET(startedRequest(next))
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/dashboard')
    expect(location.host).not.toBe('evil.com')
  })

  it('PENDING은 next가 있어도 /pending으로 고정 리다이렉트한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', stubKakaoCallback('PENDING'))
    const res = await GET(startedRequest('/accounts/new'))
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/pending')
  })

  it('kista-api 호출이 실패하면 /login?error=auth_failed에 next를 실어 재시도 목적지를 보존한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 401 })))
    const res = await GET(startedRequest('/accounts/new'))
    const location = new URL(res.headers.get('location')!)
    expect(location.searchParams.get('error')).toBe('auth_failed')
    expect(location.searchParams.get('next')).toBe('/accounts/new')
    expectStateCookieCleared(res)
    // 로그인에 실패해도 들고 있던 세션은 그대로 둔다
    expect(res.headers.getSetCookie().some((c) => /^(kista-token|refresh_token)=/.test(c))).toBe(false)
  })
})
