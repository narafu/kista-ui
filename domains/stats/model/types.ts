import type { Currency, Schema } from '@shared/lib/api-schema'
import type { paths } from '@shared/lib/api-types'
import type { PeriodQuery } from '@shared/lib/date-range'

// 스펙은 ETF 심볼을 enum으로 고정하지만, API가 새 심볼을 먼저 배포하면 UI 생성 타입보다 앞선 값이 meta.benchmarkEtf로 온다 — 화면은 문자열로 받고 요청 경계에서만 스펙 enum으로 좁힌다(EtfRequestSymbol)
export type EtfBenchmarkSymbol = string
export type EtfRequestSymbol = NonNullable<NonNullable<paths['/api/stats/housing-benchmark/etf-series']['get']['parameters']['query']>['symbol']>

export type StrategyTypeStats = Schema<'TypeStats'>

// 누적 자산 추이 기간 토글 — 서버 range 프리셋 코드 그대로 쓴다(날짜 계산은 서버). 생성 스펙의 range enum 안에서만 고른다
type EquityCurveRange = NonNullable<NonNullable<paths['/api/stats/equity-curve']['get']['parameters']['query']>['range']>
export const EQUITY_CURVE_RANGES = ['LAST_30_DAYS', 'LAST_3_MONTHS', 'LAST_6_MONTHS', 'LAST_1_YEAR', 'ALL'] as const satisfies readonly EquityCurveRange[]
export type RangeKey = (typeof EQUITY_CURVE_RANGES)[number]
export type StatsSummary = Schema<'StatsSummaryResponse'>

export type EquityPoint = Schema<'EquityCurvePoint'>
export type EquityCurve = Schema<'EquityCurveResponse'>
export type CyclePerformance = Schema<'CyclePerformanceResponse'>

// GET /api/stats/cycles 필터 — 모두 AND 조합, ticker는 서버 StrategyTicker enum 값
export type CycleStatusFilter = 'ACTIVE' | 'CLOSED'

export type StatsCyclesFilters = {
  type?: string
  accountId?: string
  ticker?: string
  status?: CycleStatusFilter
  size?: number
}

// 기간은 PeriodQuery — 프리셋이면 range만, custom이면 from/to만(서버는 함께 받으면 400)
export type HousingBenchmarkParams = PeriodQuery & (
  | {
      scope: 'PORTFOLIO' | 'STRATEGY'
      strategyId?: string
      benchmarkType: 'HOUSING'
      regionCode: string
      currency?: Currency // PORTFOLIO scope 합산 통화(생략 시 USD), STRATEGY는 서버가 무시
    }
  | {
      scope: 'PORTFOLIO' | 'STRATEGY'
      strategyId?: string
      benchmarkType: 'ETF'
      symbol: EtfBenchmarkSymbol
      currency?: Currency
    }
)

export type HousingBenchmark = Schema<'HousingBenchmarkDefinition'>
export type HousingBenchmarkPeriod = Schema<'HousingBenchmarkPeriod'>
export type HousingBenchmarkSummary = Schema<'HousingBenchmarkSummary'>
export type HousingBenchmarkPoint = Schema<'HousingBenchmarkPoint'>
export type HousingBenchmarkQuality = Schema<'HousingBenchmarkQuality'>
export type HousingBenchmarkComparison = Schema<'HousingBenchmarkComparisonResponse'>

export type HousingBenchmarkSeries = Schema<'HousingBenchmarkSeriesResponse'>
export type HousingBenchmarkRegion = Schema<'HousingBenchmarkRegionItem'>
export type HousingBenchmarkRegionsList = Schema<'HousingBenchmarkRegionsResponse'>

