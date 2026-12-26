import type { Mutation, Query, QueryClient } from '@tanstack/react-query'

// 경로 키 캐시 정책(지침서 02 3절). $api가 만든 키만 대상이다 — 쿼리 [method, 템플릿 경로, init], mutation [method, 템플릿 경로].
// 경로 키 모양이 아닌 키는 건드리지 않는다.

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      // 자동 무효화에 더할 GET 경로 접두(템플릿 표기)
      invalidates?: readonly string[]
      // false면 자동 무효화하지 않는다 — 캐시를 직접 고치는 mutation(계좌·전략 등록·수정·삭제 등)
      invalidate?: boolean
      // true면 전역 실패 토스트를 띄우지 않는다
      silent?: boolean
    }
  }
}

type ApiMutationKey = readonly [method: string, path: string]

export function apiMutationKey(mutation: Mutation<unknown, unknown, unknown, unknown>): ApiMutationKey | null {
  const key = mutation.options.mutationKey
  return key && key.length >= 2 && typeof key[0] === 'string' && typeof key[1] === 'string' && key[1].startsWith('/api/')
    ? [key[0], key[1]]
    : null
}

// 리소스 경로 = 도메인 루트 `/api/<첫 세그먼트>`, 관리자는 `/api/admin/<둘째 세그먼트>`(R1b — findings/k-invalidation-map.md 8절 재채점).
// PATCH /api/finance/transactions/{id}/share → /api/finance, POST /api/admin/users/{id}/approve → /api/admin/users.
// 집계(가계부 aggregates 등)처럼 여러 원본에 걸린 GET을 meta 없이 덮는다. 대신 거칠다 — 같은 도메인의 활성 GET은 전부 재조회되고,
// 재조회하면 안 되는 것(시드 미리보기 등)은 그 mutation이 invalidate:false로 막는다.
// ponytail: 규칙은 이 함수 하나다 — 도메인 루트가 너무 넓어지면 R2(첫 {…}에서 자르기) + meta로 좁힌다(8.4 단점)
export function resourcePath(path: string): string {
  return path.split('/').slice(0, path.startsWith('/api/admin/') ? 4 : 3).join('/')
}

export function invalidationPrefixes(path: string, meta: { invalidates?: readonly string[] } | undefined): string[] {
  return [resourcePath(path), ...(meta?.invalidates ?? [])]
}

// 실패 응답의 오류 코드가 캐시가 낡았다는 뜻일 때 다시 받을 GET 경로 접두. 실패 mutation은 무효화하지 않으므로 여기서만 돈다.
// MONTH_CLOSED(409): 다른 그룹원이 그 달을 마감했다 — 마감 목록을 다시 받아야 폼·행 작업이 선제 잠긴다(30초 캐시라 그대로면 같은 409를 되풀이한다)
const ERROR_CODE_INVALIDATES: Readonly<Partial<Record<string, readonly string[]>>> = {
  MONTH_CLOSED: ['/api/finance/monthly-closings'],
}

export function errorInvalidationPrefixes(code: string | undefined): readonly string[] {
  return (code && ERROR_CODE_INVALIDATES[code]) || []
}

// DELETE가 지운 그 항목의 GET(같은 템플릿 경로·같은 경로 변수) — 무효화하면 지운 것을 다시 받아 404가 난다. 캐시에서 뺀다
export function isDeletedItemQuery(query: Query, path: string, variables: unknown): boolean {
  const [method, queryPath, init] = query.queryKey as [unknown, unknown, { params?: { path?: unknown } } | undefined]
  if (method !== 'get' || queryPath !== path) return false
  const deleted = (variables as { params?: { path?: unknown } } | undefined)?.params?.path
  return JSON.stringify(init?.params?.path ?? null) === JSON.stringify(deleted ?? null)
}

// GET 경로 키가 접두 중 하나로 시작하는가. 접두는 세그먼트 경계로만 맞춘다(/api/stats가 /api/statsx를 잡지 않게)
export function matchesPrefixes(query: Query, prefixes: readonly string[]): boolean {
  const [method, path] = query.queryKey
  if (method !== 'get' || typeof path !== 'string') return false
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`))
}

// $api 경로 키 GET을 mutation 밖에서 무효화한다(옛 hook·SSE 브리지가 옮긴 도메인을 건드릴 때).
// exact면 그 경로만 — 접두는 세그먼트 아래 하위 경로까지 닿는다(/api/stats/housing-benchmark가 …/series까지)
export function invalidateApiPaths(
  queryClient: QueryClient,
  paths: readonly string[],
  { exact = false, refetchType }: { exact?: boolean; refetchType?: 'active' | 'all' } = {},
): Promise<void> {
  return queryClient.invalidateQueries({
    refetchType,
    predicate: (query) => (exact ? query.queryKey[0] === 'get' && paths.includes(query.queryKey[1] as string) : matchesPrefixes(query, paths)),
  })
}

// 경로별 staleTime(기본 30초는 createQueryClient — 계좌·전략 목록·단건 등). 커서 목록 키(끝이 'infinite')도 배열 접두로 받는다.
// 키는 템플릿 경로 전체다 — setQueryDefaults는 경로 문자열을 같음으로 비교한다(접두 아님).
const MINUTE = 60_000
export const STALE_TIMES: ReadonlyArray<readonly [path: string, staleTime: number]> = [
  // 자주 읽지만 mutation·체결 SSE가 명시적으로 무효화한다
  ['/api/auth/me', MINUTE],
  ['/api/stats/summary', MINUTE],
  ['/api/stats/equity-curve', MINUTE],
  ['/api/stats/cycles', MINUTE],
  ['/api/stats/housing-benchmark', MINUTE],
  ['/api/stats/housing-benchmark/series', MINUTE],
  ['/api/stats/housing-benchmark/index-series', MINUTE],
  ['/api/stats/housing-benchmark/etf-series', MINUTE],
  // 지역 목록은 KB Land 원본이 자주 바뀌지 않는다
  ['/api/stats/housing-benchmark/regions', 60 * MINUTE],
  // 월 단위 참조 데이터. 실패한 서버 조회는 dehydrate되지 않아 장기 빈 값으로 캐시되지 않는다
  ['/api/market/holidays', 24 * 60 * MINUTE],
  ['/api/market/session', 5 * MINUTE],
  // 차트 조회 비용과 최신성의 균형
  ['/api/market/candles', 10 * MINUTE],
  // 수집(KST 07:00·12:00·18:00)이 고르지 않아 짧게 둔다. 서버 max-age와 같은 값(프록시는 Cache-Control 미전달)
  ['/api/market/fear-greed', 10 * MINUTE],
  // DCA 백테스트의 공포탐욕 이력 시작일 — 과거 이력 첫날이라 사실상 바뀌지 않는다
  ['/api/backtest/dca/coverage', 60 * MINUTE],
  // 운영 설정 편집 화면. 앱 전역 소비는 meta(getMetaBundle, no-store)
  ['/api/admin/settings', 0],
  // 다른 관리자의 변경이 '받을 수 있는 관리자 없음' 경고를 바꾼다
  ['/api/admin/notification-settings', 0],
  // 거래 판단에 쓰는 라이브 값 — 마운트마다 다시 읽는다(시세, 추가·인출·등록으로 바뀌는 DCA 가용 예수금)
  ['/api/accounts/{accountId}/prices', 0],
  ['/api/accounts/{accountId}/strategy-seed-preview', 0],
  // 카드 목록 재진입 시 재사용. 취소·전략 저장·체결은 명시적으로 무효화한다
  ['/api/trading-cycles/{id}/preview', MINUTE],
  ['/api/trading-cycles/{id}/orders', MINUTE],
  // 과거 이력 중심
  ['/api/accounts/{accountId}/cycle-history', 5 * MINUTE],
  ['/api/trading-cycles/{id}/history', 5 * MINUTE],
  ['/api/daily-trades', 5 * MINUTE],
]
