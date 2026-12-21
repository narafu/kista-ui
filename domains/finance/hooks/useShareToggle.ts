'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'

// 공유·귀속 전환이 있는 가계부 리소스(카테고리는 하위 트리를 서버가 함께 전환한다)
type ShareableResource = 'transactions' | 'budgets' | 'accounts' | 'categories' | 'asset-snapshots'

// 개인 ↔ 그룹 소유 전환(PATCH …/{id}/share·unshare) — 목록 5곳이 같은 mutation 2개·성공 토스트를 반복하던 것을 묶는다.
// 무효화·실패 토스트는 전역 MutationCache. 진행 상태는 행별(id) — mutation의 isPending을 모든 행이 같이 보면
// 한 행을 공유하는 동안 다른 행 버튼까지 꺼진다.
export function useShareToggle(resource: ShareableResource) {
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set())

  function setPending(id: string, pending: boolean) {
    setPendingIds((prev) => {
      const next = new Set(prev)
      if (pending) next.add(id)
      else next.delete(id)
      return next
    })
  }

  // 콜백은 mutate 호출이 아니라 hook 옵션에 둔다 — 호출별 콜백은 마지막 호출에만 불려, 두 행을 잇달아 누르면 앞 행의 진행 표시가 풀리지 않는다
  const settle = (_data: unknown, _error: unknown, variables: { params: { path: { id: string } } }) => setPending(variables.params.path.id, false)
  const share = $api.useMutation('patch', `/api/finance/${resource}/{id}/share`, {
    onSuccess: () => { toast.success('그룹에 공유했습니다') },
    onSettled: settle,
  })
  const unshare = $api.useMutation('patch', `/api/finance/${resource}/{id}/unshare`, {
    onSuccess: () => { toast.success('개인 소유로 되돌렸습니다') },
    onSettled: settle,
  })

  // shared: 지금 그룹 소유인가(groupId 유무) — true면 귀속(unshare), false면 공유(share)
  function toggle(id: string, shared: boolean) {
    setPending(id, true)
    ;(shared ? unshare : share).mutate({ params: { path: { id } } })
  }

  return { toggle, isPending: (id: string) => pendingIds.has(id) }
}

// 행 하나를 대상으로 한 mutation(삭제 등)이 지금 그 행에 대해 진행 중인가 — 행마다 버튼을 따로 잠근다
export function isPendingFor(mutation: { isPending: boolean; variables?: { params: { path: { id: string } } } }, id: string): boolean {
  return mutation.isPending && mutation.variables?.params.path.id === id
}
