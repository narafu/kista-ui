import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { KAKAO_STATE_COOKIE, kakaoAuthorizeUrl, newKakaoState, readKakaoState, writeKakaoState } from './kakaoLogin'

describe('newKakaoState', () => {
  it('부를 때마다 다른 32바이트 난수(base64url 43자)를 만든다', () => {
    const states = new Set(Array.from({ length: 50 }, () => newKakaoState()))
    expect(states.size).toBe(50)
    for (const s of states) expect(s).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})

describe('kakaoAuthorizeUrl', () => {
  it('state·redirect_uri를 인코딩해 싣고, prompt는 넘길 때만 붙인다', () => {
    const url = new URL(kakaoAuthorizeUrl({ clientId: 'cid', redirectUri: 'https://kista.test/auth/callback', state: 'abc' }))
    expect(url.origin + url.pathname).toBe('https://kauth.kakao.com/oauth/authorize')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'cid',
      redirect_uri: 'https://kista.test/auth/callback',
      state: 'abc',
    })
    const withPrompt = new URL(kakaoAuthorizeUrl({ clientId: 'cid', redirectUri: 'r', state: 'abc', prompt: 'login' }))
    expect(withPrompt.searchParams.get('prompt')).toBe('login')
  })
})

describe('readKakaoState', () => {
  // 쓴 쿠키를 브라우저가 돌려준 그대로 request.cookies로 읽는다(Next가 값을 한 번 디코딩한다)
  function roundTrip(next: string | null) {
    const response = new Response()
    writeKakaoState(response, new Request('http://kista.test/auth/login'), { state: 'abc', next })
    const cookie = response.headers.get('set-cookie')!.split(';')[0]
    const request = new NextRequest('http://kista.test/auth/callback', { headers: { cookie } })
    return readKakaoState(request.cookies.get(KAKAO_STATE_COOKIE)?.value)
  }

  it.each([
    ['/accounts/new', '/accounts/new'],
    ['/finance?q=100%25&tag=%EA%B0%80', '/finance?q=100%25&tag=%EA%B0%80'],
    [null, null],
  ])('쓴 next(%s)를 바꾸지 않고 state와 함께 꺼낸다', (next, expected) => {
    expect(roundTrip(next)).toEqual({ state: 'abc', next: expected })
  })

  it.each([undefined, '', 'abc', '.%2Fx'])('형식이 맞지 않는 값(%s)은 null', (value) => {
    expect(readKakaoState(value)).toBeNull()
  })
})
