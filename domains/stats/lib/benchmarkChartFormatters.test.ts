import { describe, expect, it } from 'vitest'
import type { BenchmarkPoint } from '@domains/stats/model/types'
import {
  growthBadge,
  formatBenchmarkAxisMonth,
  formatBenchmarkDate,
  formatBenchmarkMonth,
  formatBenchmarkSeriesLabel,
  formatBenchmarkTooltipValue,
} from './benchmarkChartFormatters'

const POINT: BenchmarkPoint = {
  baseDate: '2026-07-01',
  investmentIndex: 184.2,
  benchmarkIndex: 151.7,
  investmentPeriodReturn: 0.031,
  benchmarkPeriodReturn: -0.004,
}

describe('benchmark chart formatters', () => {
  it('YYYY-MM-DD를 로컬 시간대와 무관한 연월로 표시한다', () => {
    expect(formatBenchmarkMonth('2026-07-01')).toBe('2026년 7월')
    expect(formatBenchmarkAxisMonth('2026-07-01')).toBe('2026.07')
  })

  it('YYYY-MM-DD를 로컬 시간대와 무관한 연월일로 표시한다', () => {
    expect(formatBenchmarkDate('2026-07-05')).toBe('2026년 7월 5일')
  })

  it('주별 포인트는 두 서버 지수와 각 주간수익률을 별도로 표시한다', () => {
    expect(formatBenchmarkTooltipValue(184.2, 'investmentIndex', POINT, false))
      .toBe('184.2 · +3.1% 주간')
    expect(formatBenchmarkTooltipValue(151.7, 'benchmarkIndex', POINT, false))
      .toBe('151.7 · -0.4% 주간')
  })

  it('일별 포인트는 두 서버 지수와 각 일간수익률을 별도로 표시한다', () => {
    expect(formatBenchmarkTooltipValue(184.2, 'investmentIndex', POINT, true))
      .toBe('184.2 · +3.1% 일간')
    expect(formatBenchmarkTooltipValue(151.7, 'benchmarkIndex', POINT, true))
      .toBe('151.7 · -0.4% 일간')
  })

  it('변동이 없거나 0.0%로 반올림되면 부호를 붙이지 않는다', () => {
    expect(formatBenchmarkTooltipValue(100, 'investmentIndex', { ...POINT, investmentPeriodReturn: 0 }, true)).toBe('100.0 · 0.0% 일간')
    expect(formatBenchmarkTooltipValue(100, 'investmentIndex', { ...POINT, investmentPeriodReturn: 0.0001 }, true)).toBe('100.0 · 0.0% 일간')
  })

  it('USD/KRW 통화를 이름 뒤 괄호에 붙인다', () => {
    expect(formatBenchmarkSeriesLabel('전체 포트폴리오', 'USD'))
      .toBe('전체 포트폴리오 (USD)')
    expect(formatBenchmarkSeriesLabel('서울 아파트 3분위', 'KRW'))
      .toBe('서울 아파트 3분위 (KRW)')
  })

  it('원본 시세 배지는 1년 이상이면 연평균, 짧으면 기간 상승률, 둘 다 없으면 -를 보인다', () => {
    expect(growthBadge(0.1, 0.25)).toEqual({ value: 0.1, text: '+10.0%/년' })
    expect(growthBadge(null, -0.032)).toEqual({ value: -0.032, text: '-3.2% (기간)' })
    expect(growthBadge(null, null)).toEqual({ value: null, text: '-' })
  })
})
