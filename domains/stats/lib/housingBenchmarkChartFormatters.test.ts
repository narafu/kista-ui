import { describe, expect, it } from 'vitest'
import type { HousingBenchmarkPoint } from '@domains/stats/model/types'
import {
  formatGrowth,
  growthValue,
  formatHousingBenchmarkAxisDate,
  formatHousingBenchmarkAxisMonth,
  formatHousingBenchmarkAxisWeek,
  formatHousingBenchmarkDate,
  formatHousingBenchmarkMonth,
  formatHousingBenchmarkSeriesLabel,
  formatHousingBenchmarkTooltipValue,
  housingBenchmarkChartNotice,
} from './housingBenchmarkChartFormatters'

const POINT: HousingBenchmarkPoint = {
  baseDate: '2026-07-01',
  investmentIndex: 184.2,
  benchmarkIndex: 151.7,
  investmentPeriodReturn: 0.031,
  benchmarkPeriodReturn: -0.004,
}

describe('housing benchmark chart formatters', () => {
  it('YYYY-MM-DD를 로컬 시간대와 무관한 연월로 표시한다', () => {
    expect(formatHousingBenchmarkMonth('2026-07-01')).toBe('2026년 7월')
    expect(formatHousingBenchmarkAxisMonth('2026-07-01')).toBe('2026.07')
  })

  it('YYYY-MM-DD를 로컬 시간대와 무관한 연월일로 표시한다', () => {
    expect(formatHousingBenchmarkDate('2026-07-05')).toBe('2026년 7월 5일')
    expect(formatHousingBenchmarkAxisDate('2026-07-05')).toBe('07.05')
  })

  it('아파트(주간) 축은 1~5년 기본 조회 기간을 고려해 연도까지 표시한다', () => {
    expect(formatHousingBenchmarkAxisWeek('2026-07-05')).toBe('26.07.05')
  })

  it('주별 포인트는 두 서버 지수와 각 주간수익률을 별도로 표시한다', () => {
    expect(formatHousingBenchmarkTooltipValue(184.2, 'investmentIndex', POINT, false))
      .toBe('184.2 · +3.1% 주간')
    expect(formatHousingBenchmarkTooltipValue(151.7, 'benchmarkIndex', POINT, false))
      .toBe('151.7 · -0.4% 주간')
  })

  it('일별 포인트는 두 서버 지수와 각 일간수익률을 별도로 표시한다', () => {
    expect(formatHousingBenchmarkTooltipValue(184.2, 'investmentIndex', POINT, true))
      .toBe('184.2 · +3.1% 일간')
    expect(formatHousingBenchmarkTooltipValue(151.7, 'benchmarkIndex', POINT, true))
      .toBe('151.7 · -0.4% 일간')
  })

  it('USD/KRW 현지 통화 단위를 사용하고 API 품질 고지와 중복되는 환율 문구를 만들지 않는다', () => {
    expect(formatHousingBenchmarkSeriesLabel('전체 포트폴리오', 'USD'))
      .toBe('전체 포트폴리오 (USD)')
    expect(formatHousingBenchmarkSeriesLabel('서울 아파트 3분위', 'KRW'))
      .toBe('서울 아파트 3분위 (KRW)')
    expect(housingBenchmarkChartNotice(false)).toBe('주간 지수와 수익률은 서버 계산값입니다.')
    expect(housingBenchmarkChartNotice(true)).toBe('일별 지수와 수익률은 서버 계산값입니다.')
    expect(housingBenchmarkChartNotice(false)).not.toContain('환율')
  })

  it('원본 시세 배지는 1년 이상이면 연평균, 짧으면 기간 상승률, 둘 다 없으면 -를 보인다', () => {
    expect(formatGrowth(0.1, 0.25)).toBe('+10.0%/년')
    expect(formatGrowth(null, -0.032)).toBe('-3.2% (기간)')
    expect(formatGrowth(null, null)).toBe('-')
    expect(growthValue(null, -0.032)).toBe(-0.032)
  })
})
