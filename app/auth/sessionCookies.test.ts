import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// 세션 쿠키 계약 — 로그인 콜백·proxy 갱신·갱신 Route Handler·로그아웃·탈퇴가 내는 Set-Cookie를 속성으로 고정한다.
// 쿠키 속성 하나가 달라지면 Safari에서 로그인이 풀린다(지침서 11의 1절). 스냅샷이 아니라 이름·Max-Age·HttpOnly·SameSite·Secure를 단언한다.

const { cookieJar } = vi.hoisted(() => ({ cookieJar: new Map<string, string>() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name)! } : undefined) }),
}))

import { GET as callback } from './callback/route'
import { GET as kakaoLogin } from './login/route'
import { POST as refreshRoute } from '../api/auth/refresh/route'
import { POST as logoutRoute } from '../api/auth/logout/route'
import { DELETE as deleteMe } from '../api/auth/me/route'
import { proxy } from '../../proxy'

interface ParsedCookie { name: string; value: string; maxAge?: number; httpOnly: boolean; sameSite?: string; secure: boolean; path?: string }

function parse(setCookie: string): ParsedCookie {
  const [pair, ...attrs] = setCookie.split(';').map((s) => s.trim())
  const eq = pair.indexOf('=')
  const c: ParsedCookie = { name: pair.slice(0, eq), value: pair.slice(eq + 1), httpOnly: false, secure: false }
  for (const a of attrs) {
    const [k, v] = a.split('=')
    const key = k.toLowerCase()
    if (key === 'max-age') c.maxAge = Number(v)
    else if (key === 'httponly') c.httpOnly = true
    else if (key === 'secure') c.secure = true
    else if (key === 'samesite') c.sameSite = v.toLowerCase()
    else if (key === 'path') c.path = v
  }
  return c
}

function cookiesOf(res: Response): Map<string, ParsedCookie> {
  return new Map(res.headers.getSetCookie().map(parse).map((c) => [c.name, c]))
}

const RT_UPSTREAM = 'refresh_token=rt-2; Path=/; Max-Age=1209600; HttpOnly; SameSite=Lax; Secure'
const jwt = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`

function expectSession(c: ParsedCookie | undefined, value: string, maxAge: number, secure: boolean) {
  expect(c).toMatchObject({ value, maxAge, httpOnly: true, sameSite: 'lax', secure, path: '/' })
}

function expectCleared(c: ParsedCookie | undefined) {
  expect(c).toMatchObject({ value: '', maxAge: 0, path: '/' })
}

function upstream(body: object, setCookie?: string) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json', ...(setCookie ? { 'set-cookie': setCookie } : {}) },
  })
}

describe.each([
  { proto: 'https', secure: true },
  { proto: 'http', secure: false },
])('세션 쿠키 계약 ($proto)', ({ proto, secure }) => {
  const headers = { 'x-forwarded-proto': proto, host: 'localhost:3000', 'user-agent': 'ua' }

  afterEach(() => {
    cookieJar.clear()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  // 상태·역할은 AT 클레임이라 캐시 쿠키를 쓰지 않는다(지침서 11의 3)
  it('로그인 콜백: AT 7일, RT는 api 것을 그대로, 상태 캐시 없음', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', vi.fn(async () => upstream({ accessToken: 'at-1', user: { status: 'ACTIVE' } }, RT_UPSTREAM)))
    const res = await callback(new NextRequest('http://localhost:3000/auth/callback?code=abc&state=s1', {
      headers: { ...headers, cookie: 'kista-kakao-state=s1.' },
    }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), 'at-1', 604800, secure)
    expect(res.headers.getSetCookie()).toContain(RT_UPSTREAM)
    expect(c.has('kista-user-status')).toBe(false)
    expect(c.has('kista-user-role')).toBe(false)
  })

  // 카카오 로그인 state(로그인 CSRF 방지): 콜백 경로에만, 10분, HttpOnly·Lax — 카카오에서 돌아오는 최상위 GET에 실려야 한다
  it('로그인 시작: state 쿠키는 콜백 경로에만 10분, 콜백이 결과와 상관없이 지운다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'cid')
    const started = kakaoLogin(new NextRequest('http://localhost:3000/auth/login', { headers }))
    expect(cookiesOf(started).get('kista-kakao-state')).toMatchObject({
      maxAge: 600, httpOnly: true, sameSite: 'lax', secure, path: '/auth/callback',
    })
    const failed = await callback(new NextRequest('http://localhost:3000/auth/callback?code=abc&state=other', {
      headers: { ...headers, cookie: 'kista-kakao-state=s1.' },
    }))
    expect(cookiesOf(failed).get('kista-kakao-state')).toMatchObject({ value: '', maxAge: 0, path: '/auth/callback' })
  })

  it('proxy 갱신: 새 AT 7일 + RT relay, 상태 캐시 없음', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const newAt = jwt({ exp: Math.floor(Date.now() / 1000) + 3600, role: 'USER', status: 'ACTIVE' })
    vi.stubGlobal('fetch', vi.fn(async () => upstream({ accessToken: newAt }, RT_UPSTREAM)))
    const expired = jwt({ exp: Math.floor(Date.now() / 1000) - 10, role: 'USER', status: 'ACTIVE' })
    const res = await proxy(new NextRequest('http://localhost:3000/accounts', {
      headers: { ...headers, cookie: `kista-token=${expired}; refresh_token=rt-1` },
    }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), newAt, 604800, secure)
    expect(res.headers.getSetCookie()).toContain(RT_UPSTREAM)
    expect(c.has('kista-user-status')).toBe(false)
    expect(c.has('kista-user-role')).toBe(false)
  })

  it('proxy 갱신 실패: 쿠키를 건드리지 않고 로그인으로(AT·RT는 둔다)', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    const expired = jwt({ exp: Math.floor(Date.now() / 1000) - 10, status: 'ACTIVE' })
    const res = await proxy(new NextRequest('http://localhost:3000/accounts', {
      headers: { ...headers, cookie: `kista-token=${expired}; refresh_token=rt-1` },
    }))
    expect(new URL(res.headers.get('location')!).pathname).toBe('/login')
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it('갱신 Route Handler: 새 AT 7일 + RT relay', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    cookieJar.set('refresh_token', 'rt-1')
    vi.stubGlobal('fetch', vi.fn(async () => upstream({ accessToken: 'at-2' }, RT_UPSTREAM)))
    const res = await refreshRoute(new NextRequest('http://localhost:3000/api/auth/refresh', { method: 'POST', headers }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), 'at-2', 604800, secure)
    expect(res.headers.getSetCookie()).toContain(RT_UPSTREAM)
    expect(c.has('kista-user-status')).toBe(false)
  })

  it('로그아웃: AT·RT를 지운다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    cookieJar.set('refresh_token', 'rt-1')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    const res = await logoutRoute(new NextRequest('http://localhost:3000/api/auth/logout', { method: 'POST', headers }))
    const c = cookiesOf(res)
    expect([...c.keys()].sort()).toEqual(['kista-token', 'refresh_token'])
    for (const name of ['kista-token', 'refresh_token']) expectCleared(c.get(name))
  })

  it('탈퇴: AT·RT를 지운다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    cookieJar.set('kista-token', 'at-1')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    const res = await deleteMe(new NextRequest('http://localhost:3000/api/auth/me', { method: 'DELETE', headers }))
    expect(res.status).toBe(204)
    const c = cookiesOf(res)
    expect([...c.keys()].sort()).toEqual(['kista-token', 'refresh_token'])
    for (const name of ['kista-token', 'refresh_token']) expectCleared(c.get(name))
  })
})
