import { describe, it, expect } from 'vitest'
import { KISTA_TOKEN_COOKIE, RT_COOKIE } from './cookies'

describe('Cookie constants', () => {
  it('should have correct cookie names (session stability)', () => {
    // These values MUST never change — they are baked into user sessions
    expect(KISTA_TOKEN_COOKIE).toBe('kista-token')
    expect(RT_COOKIE).toBe('refresh_token')
  })
})
