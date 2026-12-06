'use client'

import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@shared/api/client'

// 가계부 mutation은 소비처가 $api.useMutation('…', '/api/finance/…')을 직접 쓴다 — 무효화(/api/finance 아래 GET 전부,
// cachePolicy R1b)와 실패 토스트(서버 detail)는 전역 MutationCache가 한다. 여기 남는 것은 $api 한 번으로 안 되는 것뿐이다.

interface DeleteManyAssetSnapshotsResult {
  succeededIds: string[]
  failedCount: number
}

// 벌크 삭제 전용 엔드포인트 없음 — 개별 DELETE를 Promise.allSettled로 병렬 호출해 부분 실패를 허용한다.
// mutationKey를 $api 경로 키 모양으로 둬 전역 무효화를 받는다. mutationFn이 개별 실패를 흡수해 reject하지 않으므로
// 전역 실패 토스트는 뜨지 않는다 — 전체 실패는 onSuccess 안에서 직접 토스트를 띄운다. 부분 실패(일부만 성공) 메시지는
// 호출 feature가 failedCount를 보고 직접 표시한다("N건 성공, M건 실패" 등 조합 메시지가 필요하므로).
export function useDeleteManyAssetSnapshotsMutation() {
  return useMutation<DeleteManyAssetSnapshotsResult, Error, string[]>({
    mutationKey: ['delete', '/api/finance/asset-snapshots/{id}', 'many'],
    mutationFn: async (ids) => {
      const results = await Promise.allSettled(
        ids.map((id) => api.DELETE('/api/finance/asset-snapshots/{id}', { params: { path: { id } } })),
      )
      return {
        succeededIds: ids.filter((_, index) => results[index].status === 'fulfilled'),
        failedCount: results.filter((result) => result.status === 'rejected').length,
      }
    },
    onSuccess: ({ succeededIds, failedCount }, ids) => {
      if (succeededIds.length === 0 && failedCount > 0) {
        toast.error(ids.length > 1 ? `자산 기록 ${failedCount}건을 삭제하지 못했습니다.` : '자산 기록을 삭제하지 못했습니다.')
      }
    },
  })
}
