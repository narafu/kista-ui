import type { Schema } from '@shared/lib/api-schema'
import type { paths } from '@shared/lib/api-types'

// 스펙은 ETF 심볼을 enum으로 고정하지만, API가 새 심볼을 먼저 배포하면 UI 생성 타입보다 앞선 값이 meta.benchmarkEtf로 온다 — 화면은 문자열로 받고 요청 경계에서만 스펙 enum으로 좁힌다(EtfRequestSymbol)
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

// 벤치마크 비교 요청 쿼리 — 필터 훅이 서버 계약 모양 그대로 만든다(HOUSING이면 regionCode, ETF면 symbol)
export type BenchmarkComparisonQuery = NonNullable<paths['/api/stats/housing-benchmark']['get']['parameters']['query']>

export type HousingBenchmark = Schema<'HousingBenchmarkDefinition'>
export type HousingBenchmarkSummary = Schema<'HousingBenchmarkSummary'>
export type HousingBenchmarkPoint = Schema<'HousingBenchmarkPoint'>
export type HousingBenchmarkQuality = Schema<'HousingBenchmarkQuality'>
export type HousingBenchmarkComparison = Schema<'HousingBenchmarkComparisonResponse'>
export type BenchmarkEmptyReason = NonNullable<HousingBenchmarkComparison['emptyReason']>

export type HousingBenchmarkSeries = Schema<'HousingBenchmarkSeriesResponse'>
export type HousingBenchmarkRegion = Schema<'HousingBenchmarkRegionItem'>
export type HousingBenchmarkRegionsList = Schema<'HousingBenchmarkRegionsResponse'>

