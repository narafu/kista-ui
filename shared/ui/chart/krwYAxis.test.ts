import { describe, expect, it } from 'vitest'
import { krwYAxis } from './krwYAxis'

const tick = (masked: boolean) => (krwYAxis([1_000_000, 2_000_000], masked).tickFormatter as (value: number) => string)(2_075_000)

describe('krwYAxis', () => {
  it('금액 감추기가 켜져 있으면 눈금 숫자를 가린다', () => {
    expect(tick(false)).toBe('207.5만')
    expect(tick(true)).toBe('●●●.●만')
  })
})
