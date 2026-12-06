import type { Currency, Schema } from '@shared/lib/api-schema'
import type { paths } from '@shared/lib/api-types'
import type { PeriodQuery } from '@shared/lib/date-range'

// 허용 ETF는 관리자 운영 설정(meta.benchmarkEtf)이라 런타임 문자열이다 — 요청 경계에서만 스펙 enum으로 좁힌다(EtfRequestSymbol)
export type EtfBenchmarkSymbol = string
export type EtfRequestSymbol = NonNullable<NonNullable<paths['/api/stats/housing-benchmark/etf-series']['get']['parameters']['query']>['symbol']>

export type StrategyTypeStats = Schema<'TypeStats'>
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

