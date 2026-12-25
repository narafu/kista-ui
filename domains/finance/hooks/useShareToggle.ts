'use client'

import { useMutationState } from '@tanstack/react-query'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import type { paths } from '@shared/lib/api-types'

// 공유·귀속 전환이 있는 가계부 리소스(카테고리는 하위 트리를 서버가 함께 전환한다)
type ShareableResource = 'transactions' | 'budgets' | 'accounts' | 'categories' | 'asset-snapshots'

// 지금 진행 중인 행(경로의 {id})들 — 행마다 버튼을 따로 잠근다. mutation 하나의 isPending·variables는 마지막 호출만 가리켜,
// 두 행을 잇달아 누르면 앞 행이 끝나기 전에 풀린다. 그래서 MutationCache에서 같은 method·경로의 진행 중 호출을 모두 모은다.
export function usePendingIds(method: 'patch' | 'delete', path: keyof paths): ReadonlySet<string> {
  return new Set(useMutationState({
    // exact — 기본은 접두 일치라 variables 모양이 다른 다건 삭제([method, path, 'many'])까지 걸린다
    filters: { mutationKey: [method, path], exact: true, status: 'pending' },
    select: (mutation) => (mutation.state.variables as { params: { path: { id: string } } }).params.path.id,
  }))
}

// 개인 ↔ 그룹 소유 전환(PATCH …/{id}/share·unshare) — 목록 5곳이 같은 mutation 2개·성공 토스트를 반복하던 것을 묶는다.
// 무효화·실패 토스트는 전역 MutationCache.
export function useShareToggle(resource: ShareableResource) {
  const sharePath = `/api/finance/${resource}/{id}/share` as const
  const unsharePath = `/api/finance/${resource}/{id}/unshare` as const
  const sharingIds = usePendingIds('patch', sharePath)
  const unsharingIds = usePendingIds('patch', unsharePath)

  // 콜백은 hook 옵션에 둔다 — mutate의 호출별 콜백은 마지막 호출에만 불린다
  const share = $api.useMutation('patch', sharePath, {
    onSuccess: () => { toast.success('그룹에 공유했습니다') },
  })
  const unshare = $api.useMutation('patch', unsharePath, {
    onSuccess: () => { toast.success('입력한 사람의 개인 소유로 되돌렸습니다') },
  })

  // shared: 지금 그룹 소유인가(groupId 유무) — true면 귀속(unshare), false면 공유(share)
  function toggle(id: string, shared: boolean) {
    ;(shared ? unshare : share).mutate({ params: { path: { id } } })
  }

  return { toggle, isPending: (id: string) => sharingIds.has(id) || unsharingIds.has(id) }
}
