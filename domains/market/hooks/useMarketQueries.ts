'use client'

import { $api } from '@shared/api/client'

// SSR prefetch(app/(main)/dashboard/page.tsx)가 같은 경로 키로 채운 캐시를 그대로 소비한다.
// 실패한 서버 prefetch는 dehydrate에 포함되지 않으므로(react-query 기본 shouldDehydrateQuery가
// status:'success'만 직렬화) 여기서 바로 재조회된다 — "실패한 조회를 빈 달로 24시간 hydrate 금지" 시맨틱 보존.
export function useMonthlyHolidaysQuery(year: number, month: number) {
  const { data, isFetching, isError } = $api.useQuery('get', '/api/market/holidays', { params: { query: { year, month } } })
  return { holidays: data?.items ?? [], loading: isFetching, isError }
}

// 서버 거래일(KST)·거래일 여부. 공개 엔드포인트
export function useMarketSessionQuery({ enabled = true }: { enabled?: boolean } = {}) {
  const { data, isFetching, isError } = $api.useQuery('get', '/api/market/session', undefined, { enabled })
  return { session: data, loading: isFetching, isError }
}
