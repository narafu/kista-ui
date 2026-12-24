import { describe, expect, it } from 'vitest'
import { hasValidToken, isAdminToken, isJwtExpired, tokenUserId } from './jwt'

function makeJwt(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `header.${encoded}.signature`
}

const nowSec = () => Math.floor(Date.now() / 1000)

describe('isJwtExpired', () => {
  it('만료까지 충분히 남은 토큰은 false', () => {
    expect(isJwtExpired(makeJwt({ exp: nowSec() + 3600 }))).toBe(false)
  })
  it('이미 만료된 토큰은 true', () => {
    expect(isJwtExpired(makeJwt({ exp: nowSec() - 10 }))).toBe(true)
  })
  it('버퍼(30초) 이내에 만료될 토큰은 true', () => {
    expect(isJwtExpired(makeJwt({ exp: nowSec() + 10 }))).toBe(true)
  })
  it('세그먼트가 3개가 아니면 true', () => {
    expect(isJwtExpired('not-a-jwt')).toBe(true)
  })
  it('exp 클레임이 없으면 true', () => {
    expect(isJwtExpired(makeJwt({})))
      .toBe(true)
  })
  it('payload가 JSON이 아니면 true', () => {
    expect(isJwtExpired('h.%%%.s')).toBe(true)
  })
})

describe('hasValidToken', () => {
  it('토큰이 없으면 false', () => {
    expect(hasValidToken(undefined)).toBe(false)
    expect(hasValidToken(null)).toBe(false)
  })
  it('만료된 토큰이면 false', () => {
    expect(hasValidToken(makeJwt({ exp: nowSec() - 10 }))).toBe(false)
  })
  it('유효한 토큰이면 true', () => {
    expect(hasValidToken(makeJwt({ exp: nowSec() + 3600 }))).toBe(true)
  })
})

describe('isAdminToken', () => {
  it('role 클레임이 ADMIN일 때만 true', () => {
    expect(isAdminToken(makeJwt({ role: 'ADMIN' }))).toBe(true)
    expect(isAdminToken(makeJwt({ role: 'USER' }))).toBe(false)
  })
  it('role 클레임이 없거나(승인 전 토큰) 토큰이 깨졌거나 없으면 false', () => {
    expect(isAdminToken(makeJwt({}))).toBe(false)
    expect(isAdminToken('h.%%%.s')).toBe(false)
    expect(isAdminToken(undefined)).toBe(false)
  })
})

describe('tokenUserId', () => {
  it('sub 클레임을 사용자 id로 돌려준다', () => {
    expect(tokenUserId(makeJwt({ sub: 'u-1', role: 'ADMIN' }))).toBe('u-1')
  })
  it('sub가 없거나 문자열이 아니거나 토큰이 없으면 null', () => {
    expect(tokenUserId(makeJwt({ role: 'ADMIN' }))).toBeNull()
    expect(tokenUserId(makeJwt({ sub: 42 }))).toBeNull()
    expect(tokenUserId('h.%%%.s')).toBeNull()
    expect(tokenUserId(null)).toBeNull()
  })
})
