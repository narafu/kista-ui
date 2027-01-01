import { describe, expect, it } from 'vitest'
import { pnlRatioTextClass, pnlTextClass } from './pnl'

describe('pnlTextClass', () => {
  it('양수는 text-pos를 반환한다', () => {
    expect(pnlTextClass(10)).toBe('text-pos')
  })

  it('0은 상승색이 아닌 중립색을 반환한다', () => {
    expect(pnlTextClass(0)).toBe('text-muted-foreground')
    expect(pnlTextClass(-0)).toBe('text-muted-foreground')
  })

  it('음수는 text-neg를 반환한다', () => {
    expect(pnlTextClass(-10)).toBe('text-neg')
  })
})

describe('pnlRatioTextClass', () => {
  it.each([
    [0.123, 1, 'text-pos'],
    [-0.123, 1, 'text-neg'],
    // "0.0%"로 보이는 값은 어느 쪽이든 중립색이다
    [0.0004, 1, 'text-muted-foreground'],
    [-0.0004, 1, 'text-muted-foreground'],
    // 소수 2자리로 적으면 "-0.04%"라 색이 붙는다
    [-0.0004, 2, 'text-neg'],
    [null, 1, 'text-muted-foreground'],
  ])('%s(소수 %s자리) → %s', (ratio, digits, expected) => {
    expect(pnlRatioTextClass(ratio, digits)).toBe(expected)
  })
})
