import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fmtCompactUsd, fmtCompactMoneyNarrow, fmtKrw, fmtKrwEok, fmtMoney, fmtMoneyOrDash, fmtQuantity, fmtShares, fmtSignedMoney, roundMoney, fmtSignedUsd, fmtUsd, pnlRatioTextClass, pnlTextClass, todayKst, fmtSignedPercent, fmtSignedPercentPoint, fmtDate, fmtDateTime, fmtTime, fmtMonthDay, fmtKrwAxisTick, krwAxisScale, dateAxisTickFormatter, monthStartTicks } from './index'

afterEach(() => {
  vi.useRealTimers()
})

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

describe('todayKst', () => {
  it('UTC 자정 이후 KST로는 다음날이 되는 경계를 반영한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-16T16:00:00Z'))
    expect(todayKst()).toBe('2026-07-17')
  })

  it('UTC 기준 같은 날이지만 KST 자정 전이면 이전 날짜를 반환한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-16T14:00:00Z'))
    expect(todayKst()).toBe('2026-07-16')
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

describe('fmtDate', () => {
  it('formats a date-only string as that calendar day regardless of viewer timezone', () => {
    expect(fmtDate('2026-10-31')).toBe('2026. 10. 31.')
  })
})

describe('fmtDateTime', () => {
  it.each([
    ['2026-07-31T21:05:09Z', '2026. 8. 1. 오전 6:05:09'],
    ['2026-07-31T15:00:00Z', '2026. 8. 1. 오전 12:00:00'],
    ['2026-08-01T03:00:00Z', '2026. 8. 1. 오후 12:00:00'],
    ['2026-08-01T14:59:59Z', '2026. 8. 1. 오후 11:59:59'],
  ])('CLDR 버전과 무관하게 KST로 "YYYY. M. D. 오전/오후 h:mm:ss"를 쓴다: %s', (input, expected) => {
    expect(fmtDateTime(input)).toBe(expected)
  })
})

// 시각 표기는 보는 사람의 시간대와 무관하게 KST다 — 해외(UTC 서쪽·동쪽)에서 열어도 같은 글자가 나온다
describe.each(['America/Los_Angeles', 'Pacific/Kiritimati'])('보는 사람의 시간대가 %s여도', (timeZone) => {
  const original = process.env.TZ
  beforeEach(() => { process.env.TZ = timeZone })
  afterEach(() => { process.env.TZ = original })

  it('fmtDateTime·fmtTime은 KST로 쓴다', () => {
    expect(new Date('2026-07-31T21:05:09Z').getTimezoneOffset()).not.toBe(-540)
    expect(fmtDateTime('2026-07-31T21:05:09Z')).toBe('2026. 8. 1. 오전 6:05:09')
    expect(fmtTime('2026-07-31T21:05:09Z')).toBe(new Date('2026-07-31T21:05:09Z').toLocaleTimeString('ko-KR', { hour12: false, timeZone: 'Asia/Seoul' }))
  })

  it('fmtDate·todayKst는 달력 날짜를 밀지 않는다', () => {
    expect(fmtDate('2026-10-31')).toBe('2026. 10. 31.')
    expect(todayKst()).toBe(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }))
  })
})

describe('fmtMonthDay', () => {
  it('formats a date-only string as that calendar day regardless of viewer timezone', () => {
    expect(fmtMonthDay('2026-10-01')).toBe('10. 1.')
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

describe('fmtKrwAxisTick', () => {
  it('10만 미만은 눈금이 겹치지 않게 소수 한 자리 만 또는 원 단위로 쓴다', () => {
    expect([12_000, 9_000, 6_000, 3_000, 0].map(fmtKrwAxisTick)).toEqual(['1.2만', '9,000원', '6,000원', '3,000원', '0'])
    expect(fmtKrwAxisTick(15_000)).toBe('1.5만')
  })

  it('10만 이상은 만, 1억 이상은 억 단위', () => {
    expect(fmtKrwAxisTick(1_230_000)).toBe('123만')
    expect(fmtKrwAxisTick(250_000_000)).toBe('2.5억')
  })
})

describe('krwAxisScale', () => {
  const parseAxisLabel = (label: string) => {
    const unit = label.endsWith('억') ? 100_000_000 : label.endsWith('만') ? 10_000 : 1
    return Math.round(Number(label.replace(/[억만원,]/g, '')) * unit)
  }

  it.each([
    ['모든 값이 같다', [2_070_000, 2_070_000]],
    ['만원보다 좁게 움직인다', [2_070_000, 2_071_000]],
    ['값이 하나뿐이다', [2_074_321]],
    ['억 단위에서 조금 움직인다', [420_000_000, 421_000_000]],
    ['1억을 걸친다', [99_900_000, 100_100_000]],
    ['1억 바로 아래에서 멈춰 있다', [99_999_500, 99_999_500]],
    ['1만 바로 아래에서 멈춰 있다', [9_999, 9_999]],
    ['만원 단위에서 2천5백원 간격이 될 폭이다', [2_070_000, 2_079_000]],
    ['억 단위에서 250만원 간격이 될 폭이다', [420_000_000, 429_000_000]],
    ['음수다', [-2_070_000, -2_070_000]],
  ])('%s — 눈금 표기가 겹치지 않고 값 범위를 덮는다', (_, values) => {
    const { domain, ticks } = krwAxisScale(values)
    const labels = ticks!.map(fmtKrwAxisTick)
    expect(new Set(labels).size).toBe(labels.length)
    expect(labels.length).toBeGreaterThanOrEqual(3)
    // 표기를 되돌린 값이 눈금과 같다(반올림으로 어긋나지 않는다)
    expect(labels.map(parseAxisLabel)).toEqual(ticks)
    expect(domain![0]).toBeLessThanOrEqual(Math.min(...values))
    expect(domain![1]).toBeGreaterThanOrEqual(Math.max(...values))
  })

  it.each([
    ['범위가 넓다', [1_000_000, 3_000_000]],
    ['원 단위로 보이는 값이 넓게 움직인다', [1_000, 4_000]],
    ['값이 없다', []],
  ])('%s — recharts가 고른 눈금을 쓴다', (_, values) => {
    expect(krwAxisScale(values)).toEqual({})
  })
})

describe('dateAxisTickFormatter', () => {
  it('300일을 넘는 범위는 연·월로 쓴다', () => {
    expect(dateAxisTickFormatter(['2025-01-02', '2026-03-15'])('2026-03-15')).toBe('26.03')
  })

  it('해를 넘는 짧은 범위는 연도를 붙인 일자로 쓴다', () => {
    expect(dateAxisTickFormatter(['2025-12-01', '2026-01-20'])('2025-12-28')).toBe('25.12.28')
  })

  it('한 해 안의 짧은 범위는 월·일로 쓴다', () => {
    expect(dateAxisTickFormatter(['2026-03-01', '2026-05-01'])('2026-03-15')).toBe(fmtMonthDay('2026-03-15'))
  })
})

describe('monthStartTicks', () => {
  // 2025-01-01부터 일별 365점
  const daily = Array.from({ length: 365 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10))

  it('300일을 넘으면 각 달의 첫 날짜만 눈금으로 두어 라벨이 겹치지 않는다', () => {
    const ticks = monthStartTicks(daily)!
    expect(ticks).toHaveLength(12)
    expect(ticks[0]).toBe('2025-01-01')
    const format = dateAxisTickFormatter(daily)
    const labels = ticks.map(format)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('300일 이하면 눈금을 정하지 않는다', () => {
    expect(monthStartTicks(daily.slice(0, 90))).toBeUndefined()
    expect(monthStartTicks([])).toBeUndefined()
  })
})
