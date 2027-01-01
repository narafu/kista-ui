import { readdirSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { NextRequest } from 'next/server'
import { config, proxy } from './proxy'

function makeJwt(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `header.${encoded}.signature`
}

const nowSec = () => Math.floor(Date.now() / 1000)

// proxy() 시나리오 — 리팩토링 전 현재 동작을 잠근다(fetch mock 기반)
describe('proxy', () => {
  // 상태·역할은 AT 클레임에서 읽는다(지침서 11의 3, api 13 U1)
  const at = (claims: object, ttl = 3600) => makeJwt({ exp: nowSec() + ttl, ...claims })
  const VALID_AT = at({ status: 'ACTIVE', role: 'USER' })
  const EXPIRED_AT = at({ status: 'ACTIVE', role: 'USER' }, -10)

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  function makeRequest(
    path: string,
    cookieParts: Record<string, string> = {},
    extraHeaders: Record<string, string> = {},
  ): NextRequest {
    const cookie = Object.entries(cookieParts)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')
    const headers: Record<string, string> = { 'user-agent': 'test-agent', ...extraHeaders }
    if (cookie) headers.cookie = cookie
    return new NextRequest(`http://localhost:3000${path}`, { headers })
  }

  // /api/auth/refresh를 URL로 분기하는 fetch mock — 그 밖의 호출(/me 등)은 실패시킨다
  function stubFetch(handlers: { refresh?: () => Response }) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.includes('/api/auth/refresh')) {
        if (!handlers.refresh) throw new Error(`unexpected refresh fetch: ${url}`)
        return handlers.refresh()
      }
      throw new Error(`unexpected fetch: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  function refreshOk(accessToken: string): Response {
    return new Response(JSON.stringify({ accessToken }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'set-cookie': 'refresh_token=new-rt; Path=/; Max-Age=1209600; HttpOnly; SameSite=Lax',
      },
    })
  }

  // ① 비보호 경로(/)는 토큰 없이 통과 — 리다이렉트/fetch 없음
  it('비보호 경로는 토큰 없이 통과한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest('/'))
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // ①-b '/dashboard'는 비회원도 접근 가능 — 토큰 없이 통과, /login으로 보내지 않는다
  it('/dashboard는 토큰 없이도 통과한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest('/dashboard'))
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // ①-c 여전히 보호 경로인 /accounts는 토큰 없으면 /login으로 리다이렉트, 원래 경로를 next에 담는다
  it('/accounts는 토큰 없으면 /login?next=/accounts로 리다이렉트한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest('/accounts'))
    expect(res.status).toBe(307)
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('next')).toBe('/accounts')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // ①-d /stats/benchmark는 본인 투자 성과 비교라 보호 경로(/stats 서브라우트) — 토큰 없으면 /login으로 리다이렉트, 쿼리스트링까지 next에 보존
  it('/stats/benchmark는 토큰 없으면 쿼리스트링을 포함해 /login?next=...로 리다이렉트한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest('/stats/benchmark?tab=housing'))
    expect(res.status).toBe(307)
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('next')).toBe('/stats/benchmark?tab=housing')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // ①-e /finance는 개인 자산·부채 수동 기록이라 보호 경로 — 토큰 없으면 /login으로 리다이렉트
  it('/finance는 토큰 없으면 /login?next=/finance로 리다이렉트한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest('/finance'))
    expect(res.status).toBe(307)
    const location = new URL(res.headers.get('location')!)
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('next')).toBe('/finance')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // ② 만료 AT + 유효 RT → refresh 성공 시 새 AT/RT Set-Cookie 부착 후 통과, 새 AT의 클레임으로 판정한다
  it('만료 AT + 유효 RT는 refresh 성공 후 새 AT Set-Cookie를 붙여 통과한다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fresh = at({ status: 'ACTIVE', role: 'USER' })
    const fetchMock = stubFetch({ refresh: () => refreshOk(fresh) })
    const req = makeRequest('/dashboard', {
      'kista-token': EXPIRED_AT,
      refresh_token: 'valid-rt',
    })
    const res = await proxy(req)

    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
    // 상태 확인에 /me를 부르지 않는다 — refresh 1회뿐
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const setCookies = res.headers.getSetCookie()
    // 상태·역할 캐시 쿠키는 없다
    expect(setCookies.some((c) => c.startsWith('kista-user-status='))).toBe(false)
    expect(setCookies.some((c) => c.startsWith('kista-user-role='))).toBe(false)
    // 새 AT 쿠키
    expect(setCookies.some((c) => c.startsWith(`kista-token=${fresh}`))).toBe(true)
    // AT 쿠키 속성 보존
    const atCookie = setCookies.find((c) => c.startsWith('kista-token='))!
    expect(atCookie).toContain('Path=/')
    expect(atCookie).toContain('Max-Age=604800')
    expect(atCookie).toContain('SameSite=Lax')
    expect(atCookie).toContain('HttpOnly')
    // localhost(http)라 Secure 없음
    expect(atCookie).not.toContain('Secure')
    // RT relay 보존
    expect(setCookies.some((c) => c.startsWith('refresh_token=new-rt'))).toBe(true)
  })

  // 반려 뒤 옛 AT(ACTIVE)가 만료돼 갱신하면 새 AT(REJECTED)의 클레임으로 바로 /rejected
  it('갱신한 AT가 REJECTED면 /rejected로 보낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    stubFetch({ refresh: () => refreshOk(at({ status: 'REJECTED', role: 'USER' })) })
    const res = await proxy(makeRequest('/accounts', { 'kista-token': EXPIRED_AT, refresh_token: 'valid-rt' }))
    expect(new URL(res.headers.get('location')!).pathname).toBe('/rejected')
  })

  describe('만료 AT + refresh 결과를 알 수 없음', () => {
    const down = () => new Response('down', { status: 503 })

    it('보호 경로는 쿠키를 지우지 않고 로그인으로 보낸다', async () => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      const fetchMock = stubFetch({ refresh: down })
      const res = await proxy(makeRequest('/settings', {
        'kista-token': EXPIRED_AT,
        refresh_token: 'valid-rt',
      }))

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(new URL(res.headers.get('location')!).pathname).toBe('/login')
      expect(res.headers.getSetCookie()).toEqual([])
    })

    it('비보호 경로는 쿠키를 지우지 않고 통과한다', async () => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      stubFetch({ refresh: down })
      const res = await proxy(makeRequest('/dashboard', { 'kista-token': EXPIRED_AT, refresh_token: 'valid-rt' }))

      expect(res.headers.get('location')).toBeNull()
      expect(res.headers.getSetCookie()).toEqual([])
    })
  })

  // 지우지 않으면 죽은 쿠키로 오는 화면 요청·링크 prefetch마다 갱신을 다시 부른다
  describe('만료 AT + refresh 거절', () => {
    const DEAD = { 'kista-token': EXPIRED_AT, refresh_token: 'dead-rt' }
    const rejected = () => new Response('{}', { status: 401 })

    it.each([['/settings', '/login'], ['/login', null], ['/dashboard', null]])('%s는 세션 쿠키를 지운다', async (path, location) => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      const fetchMock = stubFetch({ refresh: rejected })
      const res = await proxy(makeRequest(path, DEAD))

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const dest = res.headers.get('location')
      expect(dest && new URL(dest).pathname).toBe(location)
      const setCookies = res.headers.getSetCookie()
      expect(setCookies).toHaveLength(2)
      for (const name of ['kista-token', 'refresh_token']) {
        expect(setCookies.some((c) => c.startsWith(`${name}=;`) && c.includes('Max-Age=0'))).toBe(true)
      }
    })

    it('RT가 없으면 갱신하지 않고 남은 AT를 지운다', async () => {
      const fetchMock = stubFetch({})
      const res = await proxy(makeRequest('/settings', { 'kista-token': EXPIRED_AT }))

      expect(fetchMock).not.toHaveBeenCalled()
      expect(res.headers.getSetCookie().some((c) => c.startsWith('kista-token=;') && c.includes('Max-Age=0'))).toBe(true)
    })

    it('/auth/callback은 지우지 않는다 — 같은 응답에 실리는 새 로그인 쿠키와 섞인다', async () => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      stubFetch({ refresh: rejected })
      const res = await proxy(makeRequest('/auth/callback?code=c&state=s', DEAD))

      expect(res.headers.getSetCookie()).toEqual([])
    })
  })

  // ③ 유효 AT는 클레임만 읽는다 — 외부 호출 없음
  it('유효 AT의 status 클레임으로 판정하고 외부 호출을 하지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest('/accounts', { 'kista-token': VALID_AT }))
    expect(res.status).toBe(200)
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.getSetCookie()).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['PENDING', '/dashboard', '/pending'],
    ['REJECTED', '/accounts', '/rejected'],
    ['ACTIVE', '/rejected', '/dashboard'],
  ])('status=%s AT로 %s에 오면 %s로 보낸다', async (status, from, to) => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const res = await proxy(makeRequest(from, { 'kista-token': at({ status, role: 'USER' }) }))
    expect(new URL(res.headers.get('location')!).pathname).toBe(to)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // 로그인 화면의 error·next가 대시보드까지 따라가면 로그인돼 있는데 "세션이 만료되었습니다"가 뜬다
  it.each([
    ['/login?error=state_mismatch', '/dashboard'],
    ['/login?next=%2Ffinance%2Fexpense%3Fmonth%3D2026-12', '/finance/expense?month=2026-12'],
    ['/login?next=https%3A%2F%2Fevil.com', '/dashboard'],
    ['/login?next=%2F%5Cevil.com', '/dashboard'],
    ['/login?next=%2Fadmin', '/dashboard'],
    ['/login?next=%2Flogin', '/dashboard'],
  ])('로그인된 사용자가 %s를 열면 %s로 보낸다', async (from, to) => {
    const res = await proxy(makeRequest(from, { 'kista-token': VALID_AT }))
    expect(res.headers.get('location')).toBe(`http://localhost:3000${to}`)
  })

  it('승인 대기 사용자는 next가 있어도 /pending으로 보낸다', async () => {
    const res = await proxy(makeRequest('/login?next=%2Ffinance', { 'kista-token': at({ status: 'PENDING' }) }))
    expect(res.headers.get('location')).toBe('http://localhost:3000/pending')
  })

  // ④ api 13 U1 배포 전에 발급된 AT(status 클레임 없음)는 만료 전이라도 한 번 갱신해 새 클레임으로 판정한다
  describe('status 클레임 없는 AT', () => {
    const LEGACY_AT = at({ role: 'USER' })

    it('갱신한 AT의 클레임으로 판정한다', async () => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      const fresh = at({ status: 'REJECTED', role: 'USER' })
      const fetchMock = stubFetch({ refresh: () => refreshOk(fresh) })
      const res = await proxy(makeRequest('/accounts', { 'kista-token': LEGACY_AT, refresh_token: 'valid-rt' }))
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(new URL(res.headers.get('location')!).pathname).toBe('/rejected')
      expect(res.headers.getSetCookie().some((c) => c.startsWith(`kista-token=${fresh}`))).toBe(true)
    })

    // AT 갱신(새 AT/RT 부착)과 실패 리다이렉트가 같이 일어나는 finalize 경로 — 전부 raw append라 둘 다 살아야 한다
    it('갱신해도 status가 없으면 다시 갱신하지 않고 보호 경로는 로그인으로 보낸다(새 AT·RT는 붙인다)', async () => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      const fetchMock = stubFetch({ refresh: () => refreshOk('still-legacy-at') })
      const res = await proxy(makeRequest('/settings', { 'kista-token': LEGACY_AT, refresh_token: 'valid-rt' }))
      expect(fetchMock).toHaveBeenCalledTimes(1)
      const location = new URL(res.headers.get('location')!)
      expect(location.pathname).toBe('/login')
      expect(location.searchParams.get('next')).toBe('/settings')
      const setCookies = res.headers.getSetCookie()
      expect(setCookies.some((c) => c.startsWith('kista-token=still-legacy-at'))).toBe(true)
      expect(setCookies.some((c) => c.startsWith('refresh_token=new-rt'))).toBe(true)
    })

    it('RT가 없으면 보호 경로는 로그인으로 보낸다', async () => {
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      const fetchMock = stubFetch({})
      const res = await proxy(makeRequest('/settings', { 'kista-token': LEGACY_AT }))
      expect(new URL(res.headers.get('location')!).pathname).toBe('/login')
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })

  // 역할은 AT의 role 클레임에서 읽는다(역할 캐시 쿠키 삭제, 지침서 11의 2)
  it('/admin은 role 클레임이 ADMIN일 때만 통과하고, 아니면 /dashboard로 보낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    stubFetch({})
    const ok = await proxy(makeRequest('/admin/users', { 'kista-token': at({ status: 'ACTIVE', role: 'ADMIN' }) }))
    expect(ok.headers.get('location')).toBeNull()
    const denied = await proxy(makeRequest('/admin/users', { 'kista-token': VALID_AT, 'kista-user-role': 'ADMIN' }))
    expect(new URL(denied.headers.get('location')!).pathname).toBe('/dashboard')
  })

  // api 13 U1 뒤 승인 전 토큰에는 role 클레임이 없다 — 갱신·리다이렉트를 되풀이하지 않고 /pending으로 한 번에 간다
  it('role 클레임 없는 PENDING 토큰은 외부 호출 없이 /pending으로 보낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const fetchMock = stubFetch({})
    const pending = at({ status: 'PENDING' })
    const res = await proxy(makeRequest('/admin', { 'kista-token': pending }))
    expect(new URL(res.headers.get('location')!).pathname).toBe('/pending')
    const stay = await proxy(makeRequest('/pending', { 'kista-token': pending }))
    expect(stay.headers.get('location')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  describe('CSP nonce', () => {
    const REPORT_ONLY = 'content-security-policy-report-only'
    const nonceOf = (policy: string | null) => policy?.match(/'nonce-([^']+)'/)?.[1]

    it('운영에서는 요청마다 다른 nonce를 응답 정책과 렌더링에 같은 값으로 넘긴다', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      const first = await proxy(makeRequest('/login'))
      const second = await proxy(makeRequest('/login'))

      const nonce = nonceOf(first.headers.get(REPORT_ONLY))
      expect(nonce).toBeTruthy()
      expect(nonceOf(second.headers.get(REPORT_ONLY))).not.toBe(nonce)
      // NextResponse.next({ request })가 덮어쓴 요청 헤더는 x-middleware-request-*로 실린다
      expect(first.headers.get('x-middleware-request-x-nonce')).toBe(nonce)
      expect(nonceOf(first.headers.get('x-middleware-request-content-security-policy'))).toBe(nonce)
    })

    it('nonce 정책의 script-src는 인라인 전체 허용을 두지 않는다', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      const policy = (await proxy(makeRequest('/login'))).headers.get(REPORT_ONLY)!
      expect(policy.split('; ').find((d) => d.startsWith('script-src'))).not.toContain('unsafe-inline')
    })

    it('요청이 보낸 nonce·정책 헤더는 쓰지 않는다', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      const res = await proxy(makeRequest('/login', {}, { 'x-nonce': 'evil', 'content-security-policy': "script-src 'nonce-evil'" }))
      expect(res.headers.get('x-middleware-request-x-nonce')).not.toBe('evil')
      expect(res.headers.get('x-middleware-request-content-security-policy')).not.toContain('evil')
    })

    it('AT를 갱신한 요청에도 nonce가 렌더링까지 간다', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
      stubFetch({ refresh: () => refreshOk(VALID_AT) })
      const res = await proxy(makeRequest('/settings', { 'kista-token': EXPIRED_AT, refresh_token: 'rt' }))
      expect(res.headers.get('x-middleware-request-x-nonce')).toBe(nonceOf(res.headers.get(REPORT_ONLY)))
      expect(res.headers.getSetCookie().some((c) => c.startsWith('kista-token='))).toBe(true)
    })

    it('개발 서버에는 붙이지 않는다', async () => {
      const res = await proxy(makeRequest('/login'))
      expect(res.headers.get(REPORT_ONLY)).toBeNull()
    })
  })
})

describe('proxy matcher', () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url })

  it.each(['/', '/dashboard', '/no.such', '/accounts/a.b', '/no-such.png', '/logo.png/x'])('화면 주소 %s는 지난다', (url) => {
    expect(matches(url)).toBe(true)
  })

  it.each([
    '/_next/static/chunks/main.js',
    '/_next/image?url=%2Flogo.png&w=64&q=75',
    '/favicon.ico',
    '/manifest.webmanifest',
    '/firebase-messaging-sw.js',
    ...readdirSync('public').map((file) => `/${file}`),
  ])('정적 파일 %s는 건너뛴다', (url) => {
    expect(matches(url)).toBe(false)
  })

  it.each(['/api/client-errors', '/api/accounts', '/api/auth/refresh'])('API %s는 건너뛴다 — 지나면 Next가 본문을 다 모은 뒤에야 apiProxy의 인증·상한이 돈다', (url) => {
    expect(matches(url)).toBe(false)
  })

  it('api로 시작할 뿐인 화면 주소는 지난다', () => {
    expect(matches('/apis')).toBe(true)
  })
})
