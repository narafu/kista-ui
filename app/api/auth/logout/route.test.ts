import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { cookiesMock } = vi.hoisted(() => ({ cookiesMock: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: cookiesMock }))

function stubCookies(values: Record<string, string>) {
  cookiesMock.mockResolvedValue({ get: (name: string) => (name in values ? { value: values[name] } : undefined) })
}

const request = () => new NextRequest('http://localhost:3000/api/auth/logout', { method: 'POST', headers: { 'user-agent': 'ua' } })

describe('/api/auth/logout POST', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('RT와 AT를 함께 넘겨 api가 RT를 지우고 AT를 블랙리스트에 올리게 한다', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    stubCookies({ refresh_token: 'rt-1', 'kista-token': 'at-1' })
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    const { POST } = await import('./route')
    const res = await POST(request())

    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/auth/logout', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Cookie: 'refresh_token=rt-1', Authorization: 'Bearer at-1' }),
    }))
    expect(res.headers.getSetCookie().map((c) => c.split('=')[0])).toEqual(expect.arrayContaining(['kista-token', 'refresh_token']))
  })

  it('RT가 없어도 AT는 블랙리스트에 올린다', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    stubCookies({ 'kista-token': 'at-1' })
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)

    const { POST } = await import('./route')
    await POST(request())

    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Record<string, string>
    expect(headers.Authorization).toBe('Bearer at-1')
    expect(headers.Cookie).toBeUndefined()
  })

  // 한쪽 쿠키가 깨져도 fetch가 TypeError로 끝나 나머지 토큰까지 살아남으면 안 된다
  it.each([
    ['RT', { refresh_token: '€', 'kista-token': 'at-1' }, { cookie: null, authorization: 'Bearer at-1' }],
    ['AT', { refresh_token: 'rt-1', 'kista-token': '€' }, { cookie: 'refresh_token=rt-1', authorization: null }],
  ])('%s 쿠키 값이 깨졌으면 그 값만 빼고 api를 부른다', async (_name, values, expected) => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    stubCookies(values)
    const sent: Headers[] = []
    // 실제 fetch처럼 헤더에 담을 수 없는 문자면 TypeError를 던진다
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(new Headers(init.headers))
      return new Response(null, { status: 204 })
    }))

    const { POST } = await import('./route')
    await POST(request())

    expect(sent.map((h) => ({ cookie: h.get('cookie'), authorization: h.get('authorization') }))).toEqual([expected])
  })

  it('api 호출이 실패해도 쿠키는 지운다', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    stubCookies({ refresh_token: 'rt-1', 'kista-token': 'at-1' })
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('timeout') }))

    const { POST } = await import('./route')
    const res = await POST(request())

    expect(res.status).toBe(200)
    expect(res.headers.getSetCookie().filter((c) => c.includes('Max-Age=0')).map((c) => c.split('=')[0])).toEqual(expect.arrayContaining(['kista-token', 'refresh_token']))
  })

  it('쿠키가 없으면 api를 부르지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    stubCookies({})
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const { POST } = await import('./route')
    await POST(request())

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('다른 사이트에서 온 POST는 403으로 막고 쿠키를 지우지 않는다', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    stubCookies({ refresh_token: 'rt-1', 'kista-token': 'at-1' })
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const { POST } = await import('./route')
    const res = await POST(new NextRequest('http://localhost:3000/api/auth/logout', {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
    }))

    expect(res.status).toBe(403)
    expect(res.headers.getSetCookie()).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
