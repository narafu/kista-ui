'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useCursorInfiniteQuery } from '@shared/lib/query'
import { listAdminErrorLogs, softDeleteAdminErrorLog } from '../api'
import type { AdminLogsQueryParams } from '../model/queryKeys'
import { adminKeys } from '../model/queryKeys'

export function useAdminErrorLogsQuery(params: AdminLogsQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: adminKeys.errorLogs(params),
    fetchPage: (cursor) => listAdminErrorLogs({ ...params, cursor }),
  })
}

export function useDeleteAdminErrorLogsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) => Promise.allSettled(ids.map((id) => softDeleteAdminErrorLog(id))),
    onSuccess: (results, ids) => {
      const deletedIds = new Set(ids.filter((_, index) => results[index]?.status === 'fulfilled'))
      if (deletedIds.size === 0) return
      // 받은 행을 전부 지우면 빈 목록 + hasMore가 남아 "기록된 오류가 없습니다"로 보이고 더 보기가 사라진다 — 다시 받는다
      return queryClient.invalidateQueries({ queryKey: adminKeys.errorLogsRoot() })
    },
  })
}
