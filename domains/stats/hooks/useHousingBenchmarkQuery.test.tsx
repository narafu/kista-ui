import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import type { Schema } from '@shared/lib/api-schema'
import { mockApi } from '@testing/mockApi'
import type {
  BenchmarkComparisonQuery,
  HousingBenchmark,
  HousingBenchmarkComparison,
  HousingBenchmarkPoint,
  HousingBenchmarkQuality,
  HousingBenchmarkSummary,
} from '../model/types'
import { useHousingBenchmarkQuery } from './useStatsQueries'

type Equal<Left, Right> = (
  <Value>() => Value extends Left ? 1 : 2
) extends <Value>() => Value extends Right ? 1 : 2 ? true : false
type Assert<Condition extends true> = Condition

type _BenchmarkMatchesSchema = Assert<Equal<
  HousingBenchmark,
  Schema<'HousingBenchmarkDefinition'>
>>
type _SummaryMatchesSchema = Assert<Equal<
  HousingBenchmarkSummary,
  Schema<'HousingBenchmarkSummary'>
>>
type _PointMatchesSchema = Assert<Equal<
  HousingBenchmarkPoint,
  Schema<'HousingBenchmarkPoint'>
>>
type _QualityMatchesSchema = Assert<Equal<
  HousingBenchmarkQuality,
  Schema<'HousingBenchmarkQuality'>
>>
type _ComparisonMatchesSchema = Assert<Equal<
  HousingBenchmarkComparison,
  Schema<'HousingBenchmarkComparisonResponse'>
>>

const params: BenchmarkComparisonQuery = {
  scope: 'PORTFOLIO',
  benchmarkType: 'HOUSING',
  regionCode: '11680',
  from: '2021-07-01',
  to: '2026-07-01',
}

const response: HousingBenchmarkComparison = {
  scope: 'PORTFOLIO',
  strategy: null,
  benchmark: {
    assetType: 'HOUSING',
    regionCode: '11680',
    regionName: '강남구',
    symbol: null,
    label: '강남구 매매가격지수',
    sourceUpdatedDate: '2026-07-01',
  },
  summary: null,
  points: [{
    baseDate: '2026-07-01',
    investmentIndex: 103.2,
    benchmarkIndex: 101.4,
    investmentPeriodReturn: 3.2,
    benchmarkPeriodReturn: 1.4,
  }],
  quality: {
    investmentCurrency: 'USD',
    benchmarkCurrency: 'KRW',
    notice: 'test',
  },
  emptyReason: null,
}

function createWrapper(queryClient: QueryClient) {
  return function QueryClientWrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

describe('useHousingBenchmarkQuery', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = createQueryClient()
  })

  afterEach(() => {
    queryClient.clear()
  })

  it('uses every filter in the request', async () => {
    const { requests } = mockApi({ 'GET /api/stats/housing-benchmark': response })
    const { result } = renderHook(() => useHousingBenchmarkQuery(params, true), {
      wrapper: createWrapper(queryClient),
    })

    await waitFor(() => expect(result.current.data).toEqual(response))

    expect(requests).toHaveLength(1)
    expect(Object.fromEntries(requests[0].query)).toEqual({
      scope: 'PORTFOLIO',
      benchmarkType: 'HOUSING',
      regionCode: '11680',
      from: '2021-07-01',
      to: '2026-07-01',
    })
  })

  it('sends symbol instead of regionCode for ETF benchmarks', async () => {
    const { requests } = mockApi({ 'GET /api/stats/housing-benchmark': response })
    const etfParams: BenchmarkComparisonQuery = { scope: 'STRATEGY', strategyId: 's1', benchmarkType: 'ETF', symbol: 'SPY' }
    const { result } = renderHook(() => useHousingBenchmarkQuery(etfParams, true), {
      wrapper: createWrapper(queryClient),
    })

    await waitFor(() => expect(result.current.data).toEqual(response))

    expect(Object.fromEntries(requests[0].query)).toEqual({ scope: 'STRATEGY', strategyId: 's1', benchmarkType: 'ETF', symbol: 'SPY' })
  })

  it('does not request data while disabled', async () => {
    const { requests } = mockApi({ 'GET /api/stats/housing-benchmark': response })
    const { result } = renderHook(() => useHousingBenchmarkQuery(params, false), {
      wrapper: createWrapper(queryClient),
    })

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))

    expect(requests).toHaveLength(0)
  })

  it('keeps previous chart data while a changed filter is loading', async () => {
    let calls = 0
    const { requests } = mockApi({
      'GET /api/stats/housing-benchmark': () => (++calls === 1 ? response : new Promise<never>(() => {})),
    })
    const { result, rerender } = renderHook(
      ({ queryParams }) => useHousingBenchmarkQuery(queryParams, true),
      {
        initialProps: { queryParams: params },
        wrapper: createWrapper(queryClient),
      }
    )

    await waitFor(() => expect(result.current.data).toEqual(response))

    rerender({ queryParams: { ...params, regionCode: '1100000000' } })

    await waitFor(() => expect(requests).toHaveLength(2))

    expect(result.current.data).toEqual(response)
    expect(result.current.isPlaceholderData).toBe(true)
  })

  it('does not keep the other asset type response while switching ETF and housing', async () => {
    let calls = 0
    const { requests } = mockApi({
      'GET /api/stats/housing-benchmark': () => (++calls === 1 ? response : new Promise<never>(() => {})),
    })
    const { result, rerender } = renderHook(
      ({ queryParams }) => useHousingBenchmarkQuery(queryParams, true),
      { initialProps: { queryParams: params }, wrapper: createWrapper(queryClient) },
    )
    await waitFor(() => expect(result.current.data).toEqual(response))

    rerender({ queryParams: { scope: 'PORTFOLIO', benchmarkType: 'ETF', symbol: 'SPY' } })

    await waitFor(() => expect(requests).toHaveLength(2))
    expect(result.current.data).toBeUndefined()
    expect(result.current.isLoading).toBe(true)
  })
})
