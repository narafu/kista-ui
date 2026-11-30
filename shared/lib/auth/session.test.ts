import { describe, expect, it } from 'vitest'
import { landingPath } from './session'

describe('landingPath', () => {
  it.each([
    // [status, role, pathname, 기대]
    ['PENDING', undefined, '/dashboard', '/pending'],
    ['PENDING', undefined, '/pending', null],
    ['PENDING', undefined, '/admin/users', '/pending'], // 승인 전 토큰에는 role이 없을 수 있다 — role을 읽지 않는다
    ['REJECTED', undefined, '/accounts', '/rejected'],
    ['REJECTED', undefined, '/rejected', null],
    ['ACTIVE', 'USER', '/', '/dashboard'],
    ['ACTIVE', 'USER', '/login', '/dashboard'],
    ['ACTIVE', 'USER', '/pending', '/dashboard'],
    ['ACTIVE', 'USER', '/rejected', '/dashboard'],
    ['ACTIVE', 'USER', '/accounts', null],
    ['ACTIVE', 'USER', '/admin', '/dashboard'],
    ['ACTIVE', 'ADMIN', '/admin/users', null],
    ['ACTIVE', undefined, '/admin', '/dashboard'],
  ] as const)('%s·%s·%s → %s', (status, role, pathname, expected) => {
    expect(landingPath({ status, role }, pathname)).toBe(expected)
  })
})
