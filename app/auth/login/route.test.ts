import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from './route'

function makeRequest(query: string, proto = 'https'): NextRequest {
  return new NextRequest(`http://localhost:3000/auth/login${query}`, {
    headers: { host: 'kista.test', 'x-forwarded-proto': proto },
  })
}

function stateCookieOf(res: Response): string {
  const sc = res.headers.getSetCookie().find((c) => c.startsWith('kista-kakao-state='))
  expect(sc).toBeDefined()
  return sc!
}

describe('/auth/login GET', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('카카오 authorize로 보내고, 보낸 state와 같은 값을 HttpOnly 쿠키에 넣는다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'cid')
    const res = GET(makeRequest('?next=%2Faccounts%2Fnew'))
    const location = new URL(res.headers.get('location')!)
    expect(location.origin + location.pathname).toBe('https://kauth.kakao.com/oauth/authorize')
    expect(location.searchParams.get('client_id')).toBe('cid')
    // 콜백과 같은 함수로 만든 공개 주소 — request.url(컨테이너 hostname)이 아니다
    expect(location.searchParams.get('redirect_uri')).toBe('https://kista.test/auth/callback')
    expect(location.searchParams.has('prompt')).toBe(false)

    const state = location.searchParams.get('state')!
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/)
    // state에는 경로를 싣지 않는다 — 경로는 쿠키에만
    expect(stateCookieOf(res)).toMatch(new RegExp(`^kista-kakao-state=${state}\\.%2Faccounts%2Fnew;`))
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('요청마다 새 state를 만든다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'cid')
    const a = new URL(GET(makeRequest('')).headers.get('location')!).searchParams.get('state')
    const b = new URL(GET(makeRequest('')).headers.get('location')!).searchParams.get('state')
    expect(a).not.toBe(b)
  })

  it('prompt=login만 카카오에 넘긴다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'cid')
    expect(new URL(GET(makeRequest('?prompt=login')).headers.get('location')!).searchParams.get('prompt')).toBe('login')
    expect(new URL(GET(makeRequest('?prompt=consent')).headers.get('location')!).searchParams.has('prompt')).toBe(false)
  })

  it('외부 도메인을 가리키는 next는 쿠키에 싣지 않는다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'cid')
    const res = GET(makeRequest('?next=https%3A%2F%2Fevil.com'))
    expect(stateCookieOf(res)).toMatch(/^kista-kakao-state=[A-Za-z0-9_-]{43}\.;/)
  })

  it('카카오 앱 키가 없으면 쿠키 없이 /login?error=kakao_config로 보낸다', async () => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', '')
    const res = GET(makeRequest('?next=%2Faccounts'))
    const location = new URL(res.headers.get('location')!)
    expect(location.origin).toBe('https://kista.test')
    expect(location.pathname).toBe('/login')
    expect(location.searchParams.get('error')).toBe('kakao_config')
    expect(location.searchParams.get('next')).toBe('/accounts')
    expect(res.headers.getSetCookie()).toEqual([])
  })
})
