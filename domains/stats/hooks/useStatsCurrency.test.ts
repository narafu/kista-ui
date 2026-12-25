import { describe, expect, it } from 'vitest'
import { resolveStatsCurrency } from './useStatsCurrency'

describe('resolveStatsCurrency', () => {
  it('선택이 없으면 USD가 있으면 USD, 없으면 목록의 첫 통화', () => {
    expect(resolveStatsCurrency(undefined, ['KRW', 'USD'])).toBe('USD')
    expect(resolveStatsCurrency(undefined, ['KRW'])).toBe('KRW')
    expect(resolveStatsCurrency(undefined, [])).toBe('USD')
    expect(resolveStatsCurrency(undefined, undefined)).toBe('USD')
  })

  it('목록에 있는 선택은 그대로, 없어진 선택은 기본값으로 돌아간다', () => {
    expect(resolveStatsCurrency('KRW', ['KRW', 'USD'])).toBe('KRW')
    expect(resolveStatsCurrency('USD', ['KRW'])).toBe('KRW')
  })

  it('통화 목록을 받기 전에는 주소의 선택을 그대로 쓴다(USD로 먼저 조회하지 않게)', () => {
    expect(resolveStatsCurrency('KRW', undefined)).toBe('KRW')
  })
})
