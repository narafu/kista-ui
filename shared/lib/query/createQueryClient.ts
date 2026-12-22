import { MutationCache, QueryClient } from '@tanstack/react-query'
import { apiErrorCode, apiMsg } from '@shared/api/errors'
import { apiMutationKey, errorInvalidationPrefixes, invalidationPrefixes, isDeletedItemQuery, matchesPrefixes, STALE_TIMES } from '@shared/api/cachePolicy'

const QUERY_DEFAULT_STALE_TIME = 30_000
const QUERY_DEFAULT_GC_TIME = 10 * 60_000
// 서버 detail이 없을 때만 쓰는 문구. 재시도를 권하지 않는다 — 연결이 끊긴 쓰기는 커밋됐을 수 있다(isServerRestarting 주석)
export const MUTATION_FALLBACK_MESSAGE = '요청을 처리하지 못했습니다.'

// sonner는 'use client' 모듈이다 — 서버 컴포넌트도 이 파일을 import하므로 브라우저에서만 불러온다(mutation은 브라우저에서만 돈다)
function toastError(message: string): void {
  if (typeof window === 'undefined') return
  void import('sonner').then(({ toast }) => toast.error(message))
}

export function createQueryClient(): QueryClient {
  // $api mutation(키 [method, '/api/…', …])만 여기서 처리한다. 옛 hook은 자기 onError·무효화를 그대로 쓴다(토스트 중복 방지)
  const mutationCache: MutationCache = new MutationCache({
    // 무효화를 기다린 뒤 hook의 onSuccess가 돈다(옛 hook의 `onSuccess: () => invalidate…`와 같은 순서)
    onSuccess: (_data, variables, _context, mutation): Promise<void> | undefined => {
      const key = apiMutationKey(mutation)
      if (!key || mutation.meta?.invalidate === false) return
      const [method, path] = key
      if (method === 'delete') queryClient.removeQueries({ predicate: (query) => isDeletedItemQuery(query, path, variables) })
      const prefixes = invalidationPrefixes(path, mutation.meta)
      return queryClient.invalidateQueries({ predicate: (query) => matchesPrefixes(query, prefixes) })
    },
    // 실패 토스트는 서버 detail 그대로, fieldErrors가 있어도 띄운다(필드 표시는 폼이 더한다 — 04 "서버 오류의 분담")
    // 낡은 캐시를 뜻하는 오류 코드(MONTH_CLOSED 등)면 그 GET을 다시 받는다(silent여도)
    onError: (error, _variables, _context, mutation) => {
      if (!apiMutationKey(mutation)) return
      const stale = errorInvalidationPrefixes(apiErrorCode(error))
      if (stale.length > 0) void queryClient.invalidateQueries({ predicate: (query) => matchesPrefixes(query, stale) })
      if (mutation.meta?.silent) return
      toastError(apiMsg(error, MUTATION_FALLBACK_MESSAGE))
    },
  })
  const queryClient: QueryClient = new QueryClient({
    mutationCache,
    defaultOptions: {
      queries: {
        staleTime: QUERY_DEFAULT_STALE_TIME,
        gcTime: QUERY_DEFAULT_GC_TIME,
        retry: 0,
        refetchOnWindowFocus: false,
      },
    },
  })
  for (const [path, staleTime] of STALE_TIMES) queryClient.setQueryDefaults(['get', path], { staleTime })
  return queryClient
}
