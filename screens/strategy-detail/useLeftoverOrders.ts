import { useState } from 'react'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import type { Strategy } from '@domains/strategy/model/types'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { $api } from '@shared/api/client'

interface CancelResult {
  failedCount: number
  credentialFailedCount: number
}

/** 일시중지했지만 취소하지 못한 주문. unknown은 취소 결과를 받지 못한 경우다 */
export type LeftoverOrders = CancelResult | 'unknown'

export interface LeftoverOrdersState {
  /** 알릴 것이 있을 때만 값이 있다 */
  leftover: LeftoverOrders | null
  /** 이 전략의 전체 취소 요청이 진행 중이다(다음 주문 카드에서 보낸 것 포함) */
  isCancelling: boolean
  /** 일시중지 직후 — 남은 주문이 있을 때만 알린다 */
  check: () => void
  /** 사용자가 누른 "다시 취소" — 성공도 토스트로 알린다 */
  retry: () => void
  /** 다음 주문 카드의 전체 취소 결과로 바꾼다 */
  record: (result: CancelResult) => void
  /** 다음 주문 카드에서 한 건을 취소했다 */
  recordOne: () => void
}

/** 증권사 키 문제뿐이면 다시 눌러도 풀리지 않는다 */
export function canRetryCancel(leftover: LeftoverOrders | null): boolean {
  if (leftover === null) return false
  return leftover === 'unknown' || leftover.failedCount > leftover.credentialFailedCount
}

/**
 * 일시중지 응답(204)은 주문 취소가 일부 실패해도 같다 — 전체 취소를 한 번 더 불러 남은 건수를 알아낸다.
 * 전체 취소는 여러 번 불러도 되고 이미 체결·취소된 주문은 실패로 세지 않는다.
 * 결과는 화면을 떠나면 잊는다(서버가 주는 조회 값이 아니라 방금 한 취소의 결과다)
 */
export function useLeftoverOrders(strategy: Strategy): LeftoverOrdersState {
  const queryClient = useQueryClient()
  const paused = strategy.status === 'PAUSED'
  const [leftover, setLeftover] = useState<LeftoverOrders | null>(null)
  // 재개하면(다른 탭 포함) 남은 주문이 정상 주문이 된다 — 숨기기만 하면 다음 일시중지 때 옛 건수가 다시 보인다
  const [wasPaused, setWasPaused] = useState(paused)
  if (wasPaused !== paused) {
    setWasPaused(paused)
    if (!paused) setLeftover(null)
  }

  const settle = (result: CancelResult) => setLeftover(result.failedCount > 0 ? result : null)
  const mutation = $api.useMutation('delete', '/api/trading-cycles/{id}/execute', {
    // 실패는 토스트가 아니라 남는 안내로 알린다
    meta: { invalidate: false, silent: true },
    onSuccess: (result) => {
      settle(result)
      void invalidateApiPaths(queryClient, ['/api/trading-cycles/{id}/preview', '/api/trading-cycles/{id}/orders'])
    },
    onError: () => setLeftover('unknown'),
  })
  const variables = { params: { path: { id: strategy.id } } }

  // 화면을 나갔다 돌아와도 요청은 서버에서 계속 돈다 — 이 컴포넌트의 isPending이 아니라 mutation 캐시로 본다
  const isCancelling = useIsMutating({
    mutationKey: ['delete', '/api/trading-cycles/{id}/execute'],
    predicate: ({ state }) => (state.variables as typeof variables | undefined)?.params.path.id === strategy.id,
  }) > 0

  return {
    leftover: paused ? leftover : null,
    isCancelling,
    check: () => mutation.mutate(variables),
    retry: () => {
      const expected = leftover === null || leftover === 'unknown' ? 1 : leftover.failedCount
      mutation.mutate(variables, {
        onSuccess: ({ cancelledCount, failedCount }) => {
          if (failedCount > 0) return
          // 서버는 이미 체결된 주문을 취소로도 실패로도 세지 않는다
          if (cancelledCount >= expected) toast.success('남은 주문을 모두 취소했습니다')
          else toast.info('취소할 주문이 더 없습니다. 체결된 주문이 있을 수 있으니 확인하세요.')
        },
      })
    },
    // 운영 중에 실패한 취소는 일시중지 뒤 남은 주문이 아니다
    record: (result) => { if (paused) settle(result) },
    recordOne: () => setLeftover((prev) => (
      prev === null || prev === 'unknown' ? prev : prev.failedCount > 1 ? { ...prev, failedCount: prev.failedCount - 1 } : null
    )),
  }
}
