import type { Mutation, Query } from '@tanstack/react-query'

// 경로 키 캐시 정책(지침서 02 3절). $api가 만든 키만 대상이다 — 쿼리 [method, 템플릿 경로, init], mutation [method, 템플릿 경로].
// 옛 entities 키(['accounts', …])와 그 mutation hook은 건드리지 않는다(도메인 단위로 옮기는 동안 두 방식이 함께 산다).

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

// 리소스 경로 = mutation 경로에서 마지막 경로 변수({…})와 그 뒤를 잘라낸 것.
// PATCH /api/finance/transactions/{id}/share → /api/finance/transactions, POST /api/finance/transactions → 그대로.
// ponytail: 규칙은 이 함수 하나다 — 무효화 대조표(findings/k-invalidation-map.md)로 02의 5a 전에 다시 채점해 바꿀 수 있다
export function resourcePath(path: string): string {
  const i = path.lastIndexOf('/{')
  return i < 0 ? path : path.slice(0, i)
}

export function invalidationPrefixes(path: string, meta: { invalidates?: readonly string[] } | undefined): string[] {
  return [resourcePath(path), ...(meta?.invalidates ?? [])]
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

// 경로별 staleTime(기본 30초는 createQueryClient). 도메인을 $api로 옮길 때 그 도메인의 값을 여기로 옮긴다 —
// docs/agents/shared.md "Stale Time" 표는 옮겨 끝나면 지운다
export const STALE_TIMES: ReadonlyArray<readonly [path: string, staleTime: number]> = []
