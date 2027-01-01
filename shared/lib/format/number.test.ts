import { describe, expect, it } from 'vitest'
import { fmtQuantity, fmtShares, fmtSignedPercent, fmtSignedPercentPoint } from './number'

describe('fmtSignedPercent', () => {
  it.each([
    ['0~1 비율을 부호 포함 %로 변환한다', 0.123, '+12.3%'],
    ['양수는 + 접두사를 붙인다', 0.456, '+45.6%'],
    ['음수는 - 부호를 유지한다', -0.123, '-12.3%'],
    ['0에는 부호를 붙이지 않는다', 0, '0.0%'],
    ['반올림하면 0이 되는 값에도 붙이지 않는다', -0.0004, '0.0%'],
    ['기본 소수 자릿수는 1자리다', 0.1234, '+12.3%'],
  ])('%s', (_title, value, expected) => {
    expect(fmtSignedPercent(value)).toBe(expected)
  })

  it('null/undefined는 -를 반환한다', () => {
    expect(fmtSignedPercent(null)).toBe('-')
    expect(fmtSignedPercent(undefined)).toBe('-')
  })

  it('digits 파라미터로 소수 자릿수를 지정할 수 있다', () => {
    expect(fmtSignedPercent(0.12345, 2)).toBe('+12.35%')
    expect(fmtSignedPercent(0.12345, 0)).toBe('+12%')
  })
})

describe('fmtSignedPercentPoint', () => {
  it.each([
    ['0~1 비율을 부호 포함 %p로 변환한다', 0.123, '+12.3%p'],
    ['양수는 + 접두사를 붙인다', 0.456, '+45.6%p'],
    ['음수는 - 부호를 유지한다', -0.123, '-12.3%p'],
    ['0에는 부호를 붙이지 않는다', 0, '0.0%p'],
  ])('%s', (_title, value, expected) => {
    expect(fmtSignedPercentPoint(value)).toBe(expected)
  })

  it('null/undefined는 -를 반환한다', () => {
    expect(fmtSignedPercentPoint(null)).toBe('-')
    expect(fmtSignedPercentPoint(undefined)).toBe('-')
  })

  it('digits 파라미터로 소수 자릿수를 지정할 수 있다', () => {
    expect(fmtSignedPercentPoint(0.12345, 2)).toBe('+12.35%p')
  })
})

describe('fmtShares', () => {
  it('수량 뒤에 "주"를 붙인다', () => {
    expect(fmtShares(12)).toBe('12주')
    expect(fmtShares(0.5)).toBe('0.5주')
  })
})

describe('fmtQuantity', () => {
  it('정수는 그대로 표시한다', () => {
    expect(fmtQuantity(12)).toBe('12')
    expect(fmtQuantity(0)).toBe('0')
  })

  it('소수는 최대 8자리에서 끝의 0을 지운다', () => {
    expect(fmtQuantity(0.000123)).toBe('0.000123')
    expect(fmtQuantity(1.5)).toBe('1.5')
    expect(fmtQuantity(0.123456789)).toBe('0.12345679')
  })

  it('8자리 아래로 내려가는 값은 0으로 표시한다', () => {
    expect(fmtQuantity(0.000000001)).toBe('0')
  })
})
