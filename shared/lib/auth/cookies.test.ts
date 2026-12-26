import { describe, it, expect } from 'vitest'
import { isSendableToken, KISTA_TOKEN_COOKIE, RT_COOKIE } from './cookies'

describe('Cookie constants', () => {
  it('should have correct cookie names (session stability)', () => {
    // These values MUST never change — they are baked into user sessions
    expect(KISTA_TOKEN_COOKIE).toBe('kista-token')
    expect(RT_COOKIE).toBe('refresh_token')
  })
})

describe('isSendableToken', () => {
  it.each(['aZ09-_', 'header.payload.sig-_'])('토큰 형식 %j는 넘긴다', (value) => {
    expect(isSendableToken(value)).toBe(true)
  })

  it.each([undefined, '', '€', 'é', 'a\u0001b', 'a\nb', 'a\n', 'a; x=1', 'a b'])('형식이 깨진 %j는 넘기지 않는다', (value) => {
    expect(isSendableToken(value)).toBe(false)
  })
})
