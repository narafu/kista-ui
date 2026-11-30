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
export function useMarketSessionQuery() {
  const { data, isFetching, isError } = $api.useQuery('get', '/api/market/session')
  return { session: data, loading: isFetching, isError }
}

// 기간 조회(양 끝 포함, 최대 5년 — 초과 시 400). 기간이 없으면 조회하지 않는다.
// ponytail: widgets/admin-privacy-trade-list/PrivacyBaseChart가 Candle[]을 받아 쓰므로 items를 풀어 준다 — 그 화면이 $api로 옮겨지면 select와 이 hook을 지운다
export function useCandlesRangeQuery(ticker: string, range: { from: string; to: string } | null) {
  return $api.useQuery(
    'get',
    '/api/market/candles',
    { params: { query: { ticker, from: range?.from, to: range?.to } } },
    { enabled: range != null, select: (data) => data.items },
  )
}
