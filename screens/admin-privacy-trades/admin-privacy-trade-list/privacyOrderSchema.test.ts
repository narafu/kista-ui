import { describe, expect, it } from 'vitest'
import { isWholeAtLeast, privacyOrderSchema } from './privacyOrderSchema'

const order = (price: string, quantity: string, direction: 'BUY' | 'SELL' = 'BUY') => ({ direction, orderType: 'LOC' as const, price, quantity })

describe('privacyOrderSchema', () => {
  it.each([
    ['10', '1', 'BUY', true],
    ['10', '', 'SELL', true], // 매도 잔량 전부
    ['10', '', 'BUY', false],
    ['10', '1.5', 'BUY', false], // 서버 수량은 정수 — 소수는 잘려 저장된다
    ['10', '0', 'SELL', false],
    ['10', '-3', 'BUY', false],
    ['0', '1', 'BUY', false],
    ['-5', '1', 'BUY', false],
  ] as const)('가격 %s · 수량 %s(%s) → %s', (price, quantity, direction, ok) => {
    expect(privacyOrderSchema.safeParse(order(price, quantity, direction)).success).toBe(ok)
  })
})

describe('isWholeAtLeast', () => {
  it.each([
    ['0', 0, true],
    ['7', 0, true],
    ['2.5', 0, false],
    ['-1', 0, false],
    ['', 0, false],
    ['1', 1, true],
    ['0', 1, false],
  ])('%j ≥ %d 정수 → %s', (value, min, ok) => {
    expect(isWholeAtLeast(value, min)).toBe(ok)
  })
})
