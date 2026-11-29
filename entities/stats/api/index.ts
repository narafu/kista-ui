import { fetchEither } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type {
  CyclePerformance,
  StatsCyclesFilters,
  EquityCurve,
  EtfPriceSeries,
  HousingBenchmarkComparison,
  HousingBenchmarkParams,
  HousingBenchmarkRegionsList,
  HousingBenchmarkSeries,
  HousingPriceIndexSeries,
  StatsSummary,
  EquityCurveParams,
} from '../model/types'
import type { Currency } from '@shared/lib/api-schema'
import type { CursorPage } from '@shared/lib/query'

export async function getStatsSummary(currency: Currency, token?: string): Promise<StatsSummary> {
  return fetchEither<StatsSummary>(`/api/stats/summary${buildQueryString({ currency })}`, { method: 'GET' }, token)
}

export async function getEquityCurve(
  params: EquityCurveParams,
  token?: string
): Promise<EquityCurve> {
  const qs = buildQueryString(params)
  return fetchEither<EquityCurve>(`/api/stats/equity-curve${qs}`, { method: 'GET' }, token)
}

export async function getStatsCycles(
  params: StatsCyclesFilters & { cursor?: string },
  token?: string
): Promise<CursorPage<CyclePerformance>> {
  const qs = buildQueryString(params)
  return fetchEither<CursorPage<CyclePerformance>>(`/api/stats/cycles${qs}`, { method: 'GET' }, token)
}

export async function getHousingBenchmarkComparison(
  params: HousingBenchmarkParams,
  token?: string
): Promise<HousingBenchmarkComparison> {
  const qs = buildQueryString({
    scope: params.scope,
    benchmarkType: params.benchmarkType,
    strategyId: params.strategyId,
    regionCode: params.benchmarkType === 'HOUSING' ? params.regionCode : undefined,
    symbol: params.benchmarkType === 'HOUSING' ? undefined : params.symbol,
    from: params.from,
    to: params.to,
    currency: params.currency,
  })
  return fetchEither<HousingBenchmarkComparison>(
    `/api/stats/housing-benchmark${qs}`,
    { method: 'GET' },
    token
  )
}

export async function getHousingBenchmarkSeries(
  params: { from?: string; to?: string; regionCode?: string },
  token?: string
): Promise<HousingBenchmarkSeries> {
  const qs = buildQueryString(params)
  return fetchEither<HousingBenchmarkSeries>(
    `/api/stats/housing-benchmark/series${qs}`,
    { method: 'GET' },
    token
  )
}

export async function getHousingPriceIndexSeries(
  params: { from?: string; to?: string; regionCode?: string },
  token?: string
): Promise<HousingPriceIndexSeries> {
  const qs = buildQueryString(params)
  return fetchEither<HousingPriceIndexSeries>(
    `/api/stats/housing-benchmark/index-series${qs}`,
    { method: 'GET' },
    token
  )
}

export async function getEtfPriceSeries(
  params: { from?: string; to?: string; symbol: string },
  token?: string
): Promise<EtfPriceSeries> {
  const qs = buildQueryString(params)
  return fetchEither<EtfPriceSeries>(
    `/api/stats/housing-benchmark/etf-series${qs}`,
    { method: 'GET' },
    token
  )
}

// KB Land가 실제 제공하는 지역 목록 — 하드코딩 금지, DB 동적 조회
export async function getHousingBenchmarkRegions(token?: string): Promise<HousingBenchmarkRegionsList> {
  return fetchEither<HousingBenchmarkRegionsList>(
    '/api/stats/housing-benchmark/regions',
    { method: 'GET' },
    token
  )
}
