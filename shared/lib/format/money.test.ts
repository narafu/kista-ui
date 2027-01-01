import { describe, expect, it } from 'vitest'
import { fmtCompactMoneyNarrow, fmtCompactUsd, fmtKrw, fmtKrwEok, fmtMoney, fmtMoneyOrDash, fmtSignedMoney, fmtSignedUsd, fmtUsd, roundMoney } from './money'

describe('fmtUsd', () => {
  it('천단위 구분자를 포함한다', () => {
    expect(fmtUsd(1234567.891)).toBe('1,234,567.89')
  })

  it('기본 소수 자릿수는 2자리다', () => {
    expect(fmtUsd(1)).toBe('1.00')
  })

  it('digits 파라미터로 소수 자릿수를 지정할 수 있다', () => {
    expect(fmtUsd(1234.5, 0)).toBe('1,235')
    expect(fmtUsd(1.23456, 4)).toBe('1.2346')
  })
})

describe('fmtSignedUsd', () => {
  it.each([
    ['양수는 + 접두사를 붙인다', 1234.5, '+1,234.50'],
    ['0에는 부호를 붙이지 않는다', 0, '0.00'],
    ['반올림하면 0이 되는 음수에도 붙이지 않는다', -0.001, '0.00'],
    ['음수는 - 부호를 그대로 유지한다', -1234.5, '-1,234.50'],
  ])('%s', (_title, value, expected) => {
    expect(fmtSignedUsd(value)).toBe(expected)
  })

  it('symbol을 주면 부호와 숫자 사이에 삽입한다', () => {
    expect(fmtSignedUsd(150.5, 2, '$')).toBe('+$150.50')
    expect(fmtSignedUsd(-20, 2, '$')).toBe('-$20.00')
  })
})

describe('fmtKrwEok', () => {
  it('만원 단위 값을 억원 단위로 반올림한다', () => {
    expect(fmtKrwEok(344468.13)).toBe('34.4억')
  })

  it('digits 파라미터로 소수 자릿수를 지정할 수 있다', () => {
    expect(fmtKrwEok(344468.13, 0)).toBe('34억')
    expect(fmtKrwEok(344468.13, 2)).toBe('34.45억')
  })

  it('0은 0억을 반환한다', () => {
    expect(fmtKrwEok(0)).toBe('0.0억')
  })
})

describe('fmtKrw', () => {
  it('천단위 구분자와 "원" 접미사를 붙인다', () => {
    expect(fmtKrw(1000000)).toBe('1,000,000원')
  })

  it('0은 0원을 반환한다', () => {
    expect(fmtKrw(0)).toBe('0원')
  })
})

describe('fmtMoney', () => {
  it('USD는 $와 소수 둘째 자리로 표시한다', () => {
    expect(fmtMoney(1234.5, 'USD')).toBe('$1,234.50')
  })

  it('KRW는 원 단위로 표시한다', () => {
    expect(fmtMoney(1234567, 'KRW')).toBe('1,234,567원')
  })
})

describe('fmtCompactUsd', () => {
  it('소수 최대 1자리로 축약한다', () => {
    expect(fmtCompactUsd(7_600_000_000)).toBe('$7.6B')
    expect(fmtCompactUsd(12_345_000_000)).toBe('$12.3B')
    expect(fmtCompactUsd(12_500_000_000)).toBe('$12.5B')
    expect(fmtCompactUsd(950)).toBe('$950')
  })

})

describe('fmtCompactMoneyNarrow USD', () => {
  it('유효숫자 2자리로 축약한다', () => {
    expect(fmtCompactMoneyNarrow(12_345_000_000, 'USD')).toBe('$12B')
    expect(fmtCompactMoneyNarrow(123_456, 'USD')).toBe('$120K')
    expect(fmtCompactMoneyNarrow(1_234, 'USD')).toBe('$1.2K')
  })
})

describe('fmtMoney', () => {
  it('통화별 단위를 붙인다', () => {
    expect(fmtMoney(1234.5, 'USD')).toBe('$1,234.50')
    expect(fmtMoney(1234, 'KRW')).toBe('1,234원')
  })
  it('KRW 소수는 원 단위로 반올림하고 0이 되는 음수에 -를 붙이지 않는다', () => {
    expect(fmtMoney(49089.71, 'KRW')).toBe('49,090원')
    expect(fmtMoney(-0.22, 'KRW')).toBe('0원')
    expect(fmtSignedMoney(-0.22, 'KRW')).toBe('0원')
    expect(fmtSignedMoney(-1.5, 'USD')).toBe('-$1.50')
  })
})

describe('fmtSignedMoney', () => {
  it('부호를 통화 단위 앞에 둔다', () => {
    expect(fmtSignedMoney(1.5, 'USD')).toBe('+$1.50')
    expect(fmtSignedMoney(-1000, 'KRW')).toBe('-1,000원')
    expect(fmtSignedMoney(0, 'USD')).toBe('$0.00')
  })
})

describe('roundMoney', () => {
  it('KRW는 원 단위, USD는 센트 단위로 반올림한다', () => {
    expect(roundMoney(1234.5, 'KRW')).toBe(1235)
    expect(roundMoney(10.554, 'USD')).toBe(10.55)
  })
})

describe('fmtMoneyOrDash', () => {
  it('값이 있으면 통화 금액, 없으면 -', () => {
    expect(fmtMoneyOrDash(1234.4, 'KRW')).toBe('1,234원')
    expect(fmtMoneyOrDash(1234.5, 'USD')).toBe('$1,234.50')
    expect(fmtMoneyOrDash(null, 'USD')).toBe('-')
    expect(fmtMoneyOrDash(undefined, 'KRW')).toBe('-')
  })
})
