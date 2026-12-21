'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { apiMsg } from '@shared/api/errors'

// 가계부 mutation은 소비처가 $api.useMutation('…', '/api/finance/…')을 직접 쓴다 — 무효화(/api/finance 아래 GET 전부,
// cachePolicy R1b)와 실패 토스트(서버 detail)는 전역 MutationCache가 한다. 여기 남는 것은 $api 한 번으로 안 되는 것뿐이다.

interface DeleteManyAssetSnapshotsResult {
  succeededIds: string[]
  failedCount: number
  // 첫 실패의 서버 detail(403 남의 기록·409 마감월 등). detail이 없으면 null
  failureReason: string | null
}

// 실패 안내 문장 끝에 서버 사유를 붙인다
export function withFailureReason(message: string, reason: string | null): string {
  return reason ? `${message} ${reason}` : message
}

// 벌크 삭제 전용 엔드포인트 없음 — 개별 DELETE를 Promise.allSettled로 병렬 호출해 부분 실패를 허용한다.
// mutationKey를 $api 경로 키 모양으로 둬 전역 무효화를 받는다. mutationFn이 개별 실패를 흡수해 reject하지 않으므로
// 전역 실패 토스트는 뜨지 않는다 — 전체 실패는 onSuccess 안에서 직접 토스트를 띄운다(첫 실패의 서버 사유를 붙인다).
// 부분 실패(일부만 성공) 메시지는 호출 feature가 failedCount·failureReason을 보고 직접 표시한다("N건 삭제, M건 실패" 등 조합 메시지).
// 한 건 삭제는 이 hook을 쓰지 않는다 — $api.useMutation + deleteWithUndo라 서버 사유가 전역 토스트로 뜬다.
export function useDeleteManyAssetSnapshotsMutation() {
  return useMutation<DeleteManyAssetSnapshotsResult, Error, string[]>({
    mutationKey: ['delete', '/api/finance/asset-snapshots/{id}', 'many'],
    mutationFn: async (ids) => {
      const results = await Promise.allSettled(
        ids.map((id) => api.DELETE('/api/finance/asset-snapshots/{id}', { params: { path: { id } } })),
      )
      const firstFailure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      return {
        succeededIds: ids.filter((_, index) => results[index].status === 'fulfilled'),
        failedCount: results.filter((result) => result.status === 'rejected').length,
        failureReason: firstFailure ? apiMsg(firstFailure.reason, '') || null : null,
      }
    },
    onSuccess: ({ succeededIds, failedCount, failureReason }, ids) => {
      if (succeededIds.length === 0 && failedCount > 0) {
        toast.error(withFailureReason(ids.length > 1 ? `자산 기록 ${failedCount}건을 삭제하지 못했습니다.` : '자산 기록을 삭제하지 못했습니다.', failureReason))
      }
    },
  })
}

// 다건 삭제의 실행 취소 — restore를 한 mutation으로 묶어 /api/finance 무효화를 건마다가 아니라 한 번만 한다.
// 전부 보낸 뒤(allSettled) 하나라도 실패하면 첫 실패로 reject해 전역 토스트가 그 서버 사유를 띄운다.
// 실패해도 일부는 복구됐을 수 있어 hook에서 /api/finance를 다시 받는다(전역 무효화는 성공 때만 돈다).
export function useRestoreManyAssetSnapshotsMutation() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, string[]>({
    mutationKey: ['post', '/api/finance/asset-snapshots/{id}/restore', 'many'],
    mutationFn: async (ids) => {
      const results = await Promise.allSettled(
        ids.map((id) => api.POST('/api/finance/asset-snapshots/{id}/restore', { params: { path: { id } } })),
      )
      const firstFailure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (firstFailure) throw firstFailure.reason
    },
    onError: () => invalidateApiPaths(queryClient, ['/api/finance']),
  })
}
