import type { Currency, Schema } from '@shared/lib/api-schema'

export type EtfBenchmarkSymbol = string

export type StrategyTypeStats = Schema<'TypeStats'>
export type StatsSummary = Schema<'StatsSummaryResponse'>

export type EquityCurveParams = {
  from?: string
  to?: string
  type?: string
  currency?: Currency
}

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

export type HousingBenchmarkParams =
  | {
      scope: 'PORTFOLIO' | 'STRATEGY'
      strategyId?: string
      benchmarkType: 'HOUSING'
      regionCode: string
      from?: string
      to?: string
      currency?: Currency // PORTFOLIO scope 합산 통화(생략 시 USD), STRATEGY는 서버가 무시
    }
  | {
      scope: 'PORTFOLIO' | 'STRATEGY'
      strategyId?: string
      benchmarkType: 'ETF'
      symbol: EtfBenchmarkSymbol
      from?: string
      to?: string
      currency?: Currency
    }

export type HousingBenchmark = Schema<'HousingBenchmarkDefinition'>
export type HousingBenchmarkPeriod = Schema<'HousingBenchmarkPeriod'>
export type HousingBenchmarkSummary = Schema<'HousingBenchmarkSummary'>
export type HousingBenchmarkPoint = Schema<'HousingBenchmarkPoint'>
export type HousingBenchmarkQuality = Schema<'HousingBenchmarkQuality'>
export type HousingBenchmarkComparison = Schema<'HousingBenchmarkComparisonResponse'>

export type HousingBenchmarkSeries = Schema<'HousingBenchmarkSeriesResponse'>
export type HousingBenchmarkRegion = Schema<'HousingBenchmarkRegionItem'>
export type HousingBenchmarkRegionsList = Schema<'HousingBenchmarkRegionsResponse'>

export type HousingPriceIndexSeries = Schema<'HousingPriceIndexSeriesResponse'>

export type EtfPriceSeries = Schema<'EtfPriceSeriesResponse'>
