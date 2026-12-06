'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { AdminLogsQueryParams } from '../model/types'

// 처리 안 된 오류만 — 건수 상한 없음
export function useAdminErrorLogsQuery(params: AdminLogsQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/admin/logs/errors', { params: { query: params } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/admin/logs/errors', { params: { query: { ...params, cursor } } })).data!,
  })
}

// 여러 건을 개별 DELETE로 보낸다 — 일부만 실패해도 지워진 것은 반영해야 해서 $api.useMutation 하나로 못 쓴다
export function useDeleteAdminErrorLogsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) =>
      Promise.allSettled(ids.map((id) => api.DELETE('/api/admin/logs/errors/{id}', { params: { path: { id } } }))),
    onSuccess: (results) => {
      if (!results.some((result) => result.status === 'fulfilled')) return
      // 받은 행을 전부 지우면 빈 목록 + hasMore가 남아 "기록된 오류가 없습니다"로 보이고 더 보기가 사라진다 — 다시 받는다
      return invalidateApiPaths(queryClient, ['/api/admin/logs/errors'])
    },
  })
}
