'use client'

import { useState } from 'react'
import { useInfiniteQuery, type InfiniteData, type QueryKey } from '@tanstack/react-query'

// kista-api 페이지형 목록 봉투(CursorPage<T>) — nextCursor는 마지막 페이지에서 생략된다. hasMore가 false면 nextCursor는 무시한다.
export interface CursorPage<T> {
  items: T[]
  nextCursor?: string | null
  hasMore: boolean
}

interface Options<T> {
  queryKey: QueryKey
  fetchPage: (cursor: string | undefined) => Promise<CursorPage<T>>
  enabled?: boolean
  staleTime?: number
}

// 커서 목록 공용 훅. 커서는 조회 조건(필터·정렬)에 묶인 불투명 문자열이라 조건이 바뀌면 새 키로 첫 페이지부터 받는다.
// 새 키 첫 응답 전에는 이전 조건의 목록을 보이되(isPlaceholderData) 이전 조건의 커서로 이어 받지 않도록 hasNextPage를 끈다.
export function useCursorInfiniteQuery<T>({ queryKey, fetchPage, enabled = true, staleTime }: Options<T>) {
  const { data, isLoading, isError, error, isPlaceholderData, isFetching, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery<CursorPage<T>, Error, InfiniteData<CursorPage<T>>>({
      queryKey,
      queryFn: ({ pageParam }) => fetchPage(pageParam as string | undefined),
      initialPageParam: undefined,
      getNextPageParam: (last) => (last.hasMore ? (last.nextCursor ?? undefined) : undefined),
      // 꺼진(enabled=false) 쿼리에도 placeholder가 붙으면 isPlaceholderData가 영영 true라 "갱신 중"이 멈추지 않는다
      placeholderData: enabled ? (prev) => prev : undefined,
      enabled,
      // 값이 있을 때만 넘긴다 — undefined를 명시하면 QueryClient 기본값·경로별 STALE_TIMES를 덮어 0이 된다
      ...(staleTime !== undefined && { staleTime }),
    })

  // RQ의 isFetchNextPageError는 다른 재조회(포커스·무효화)가 fetchMeta를 지우면 꺼진다 —
  // "더 보기" 클릭 결과로 직접 기록해 다음 클릭이나 조회 조건(scope) 변경 전까지 안내를 유지한다
  const scope = JSON.stringify(queryKey)
  const [failedScope, setFailedScope] = useState<string | null>(null)

  async function loadNextPage() {
    setFailedScope(null)
    // 진행 중인 무효화 재조회를 취소하고 낡은 커서로 이어 붙이지 않는다. 대신 그때는 재조회 promise가 돌아오므로
    // 재조회가 끝난 뒤 새 커서로 한 번 더 받는다(그러지 않으면 클릭이 아무 일도 안 한 것이 된다)
    const wasRefetching = isFetching && !isFetchingNextPage
    let result = await fetchNextPage({ cancelRefetch: false })
    if (wasRefetching && !result.isError && result.hasNextPage) result = await fetchNextPage({ cancelRefetch: false })
    if (result.isFetchNextPageError) setFailedScope(scope)
  }

  return {
    items: data?.pages.flatMap((p) => p.items) ?? [],
    isLoading,
    // "더 보기"·재조회 실패도 isError가 되지만, 이미 받은 페이지는 덮지 않도록 데이터가 없을 때만 오류로 넘긴다
    isError: isError && !data,
    error,
    isPlaceholderData,
    isFetching,
    hasNextPage: hasNextPage && !isPlaceholderData,
    isFetchingNextPage,
    isFetchNextPageError: failedScope === scope,
    fetchNextPage: loadNextPage,
  }
}
