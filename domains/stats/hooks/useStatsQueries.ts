'use client'

import { $api, api } from '@shared/api/client'
import type { paths } from '@shared/lib/api-types'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { HousingBenchmarkParams, StatsCyclesFilters } from '../model/types'

type Query<P extends keyof paths> = NonNullable<paths[P] extends { get: { parameters: { query?: infer Q } } } ? Q : never>

// 지역(HOUSING)이면 regionCode, ETF면 symbol만 보낸다(맞지 않는 쪽 파라미터는 요청에서 뺀다).
// 필터가 바뀌어도 이전 차트를 그대로 보이다가 새 응답으로 바꾼다(placeholderData) — 단 자산 종류(ETF↔아파트)가
// 바뀌면 이전 응답은 다른 자산의 결과라 보이지 않고 로딩 상태로 둔다
export function useHousingBenchmarkQuery(params: HousingBenchmarkParams, enabled: boolean) {
  const query = {
    scope: params.scope,
    benchmarkType: params.benchmarkType,
    strategyId: params.strategyId,
    regionCode: params.benchmarkType === 'HOUSING' ? params.regionCode : undefined,
    symbol: params.benchmarkType === 'HOUSING' ? undefined : params.symbol,
    range: params.range,
    from: params.from,
    to: params.to,
    currency: params.currency,
  } as Query<'/api/stats/housing-benchmark'>
  return $api.useQuery('get', '/api/stats/housing-benchmark', { params: { query } }, {
    enabled,
    placeholderData: (previous) => (previous?.benchmark.assetType === params.benchmarkType ? previous : undefined),
  })
}

// 사이클 성과 커서 목록. 키는 $api 경로 키 모양이라 전역 무효화(/api/stats)가 닿는다
export function useStatsCyclesQuery(filters: StatsCyclesFilters = {}) {
  const query = filters as Query<'/api/stats/cycles'>
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/stats/cycles', { params: { query } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/stats/cycles', { params: { query: { ...query, cursor } } })).data!,
  })
}
