import { describe, expect, it } from 'vitest'
import { kakaoAuthorizeUrl, newKakaoState, readKakaoState } from './kakaoLogin'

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
  it.each([
    ['abc.%2Faccounts%2Fnew', { state: 'abc', next: '/accounts/new' }],
    ['abc.', { state: 'abc', next: null }],
  ])('%s → state와 next를 꺼낸다', (value, expected) => {
    expect(readKakaoState(value)).toEqual(expected)
  })

  it.each([undefined, '', 'abc', '.%2Fx', 'abc.%E0%A4%A'])('형식이 맞지 않는 값(%s)은 null', (value) => {
    expect(readKakaoState(value)).toBeNull()
  })
})
