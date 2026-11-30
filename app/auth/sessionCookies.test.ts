import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// 세션 쿠키 계약 — 로그인 콜백·proxy 갱신·갱신 Route Handler·로그아웃·탈퇴가 내는 Set-Cookie를 속성으로 고정한다.
// 쿠키 속성 하나가 달라지면 Safari에서 로그인이 풀린다(지침서 11의 1절). 스냅샷이 아니라 이름·Max-Age·HttpOnly·SameSite·Secure를 단언한다.

const { cookieJar } = vi.hoisted(() => ({ cookieJar: new Map<string, string>() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name)! } : undefined) }),
}))

import { GET as callback } from './callback/route'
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

  it('로그인 콜백: AT 7일, 상태 캐시 1시간, RT는 api 것을 그대로', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', vi.fn(async () => upstream({ accessToken: 'at-1', user: { status: 'ACTIVE' } }, RT_UPSTREAM)))
    const res = await callback(new NextRequest('http://localhost:3000/auth/callback?code=abc', { headers }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), 'at-1', 604800, secure)
    expectSession(c.get('kista-user-status'), 'ACTIVE', 3600, secure)
    expect(res.headers.getSetCookie()).toContain(RT_UPSTREAM)
    expect(c.has('kista-user-role')).toBe(false)
  })

  it('로그인 콜백: PENDING은 상태를 캐시하지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', vi.fn(async () => upstream({ accessToken: 'at-1', user: { status: 'PENDING' } }, RT_UPSTREAM)))
    const res = await callback(new NextRequest('http://localhost:3000/auth/callback?code=abc', { headers }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), 'at-1', 604800, secure)
    expect(c.has('kista-user-status')).toBe(false)
  })

  it('proxy 갱신: 새 AT 7일 + RT relay, /me 결과를 상태 캐시 1시간으로', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    const newAt = jwt({ exp: Math.floor(Date.now() / 1000) + 3600, role: 'USER' })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => String(input).includes('/refresh')
      ? upstream({ accessToken: newAt }, RT_UPSTREAM)
      : upstream({ status: 'ACTIVE', role: 'USER' })))
    const expired = jwt({ exp: Math.floor(Date.now() / 1000) - 10 })
    const res = await proxy(new NextRequest('http://localhost:3000/accounts', {
      headers: { ...headers, cookie: `kista-token=${expired}; refresh_token=rt-1` },
    }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), newAt, 604800, secure)
    expectSession(c.get('kista-user-status'), 'ACTIVE', 3600, secure)
    expect(res.headers.getSetCookie()).toContain(RT_UPSTREAM)
    expect(c.has('kista-user-role')).toBe(false)
  })

  it('proxy 갱신 실패: 상태 캐시를 지운다(AT·RT는 두고 로그인으로)', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    const expired = jwt({ exp: Math.floor(Date.now() / 1000) - 10 })
    const res = await proxy(new NextRequest('http://localhost:3000/accounts', {
      headers: { ...headers, cookie: `kista-token=${expired}; refresh_token=rt-1; kista-user-status=ACTIVE` },
    }))
    const c = cookiesOf(res)
    expectCleared(c.get('kista-user-status'))
    expect(c.has('kista-token')).toBe(false)
    expect(c.has('refresh_token')).toBe(false)
  })

  it('갱신 Route Handler: 새 AT 7일 + RT relay, 상태 캐시 삭제', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    cookieJar.set('refresh_token', 'rt-1')
    vi.stubGlobal('fetch', vi.fn(async () => upstream({ accessToken: 'at-2' }, RT_UPSTREAM)))
    const res = await refreshRoute(new NextRequest('http://localhost:3000/api/auth/refresh', { method: 'POST', headers }))
    const c = cookiesOf(res)
    expectSession(c.get('kista-token'), 'at-2', 604800, secure)
    expect(res.headers.getSetCookie()).toContain(RT_UPSTREAM)
    expectCleared(c.get('kista-user-status'))
  })

  it('로그아웃: AT·상태 캐시·RT를 지운다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    cookieJar.set('refresh_token', 'rt-1')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    const res = await logoutRoute(new NextRequest('http://localhost:3000/api/auth/logout', { method: 'POST', headers }))
    const c = cookiesOf(res)
    for (const name of ['kista-token', 'kista-user-status', 'refresh_token']) expectCleared(c.get(name))
  })

  it('탈퇴: AT·상태 캐시·RT를 지운다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://kista-api.test')
    cookieJar.set('kista-token', 'at-1')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    const res = await deleteMe()
    expect(res.status).toBe(204)
    const c = cookiesOf(res)
    for (const name of ['kista-token', 'kista-user-status', 'refresh_token']) expectCleared(c.get(name))
  })
})
