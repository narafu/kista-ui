'use client'

import { toast } from 'sonner'
import { useArchiveStrategyMutation, useDeleteStrategyMutation, usePauseStrategyMutation, useResumeStrategyMutation } from '@domains/strategy/hooks/useStrategyMutations'
import type { Strategy } from '@domains/strategy/model/types'

interface Options {
  onDeleted?: () => void
  onArchived?: () => void
}

export function useManageStrategyMutations({ onDeleted, onArchived }: Options = {}) {
  const pauseMutation = usePauseStrategyMutation()
  const resumeMutation = useResumeStrategyMutation()
  const deleteMutation = useDeleteStrategyMutation()
  const archiveMutation = useArchiveStrategyMutation()

  // 실패 토스트는 전역 MutationCache가, 종속 조회 무효화는 hook의 onSuccess가 끝낸 뒤 이 콜백이 돈다
  function withActionFeedback(
    mutation: { mutate: (variables: { params: { path: { id: string } } }, opts: { onSuccess: () => void }) => void },
    strategy: Strategy,
    successMessage: string,
    after?: () => void,
  ) {
    mutation.mutate({ params: { path: { id: strategy.id } } }, {
      onSuccess: () => {
        toast.success(successMessage)
        after?.()
      },
    })
  }

  // ConfirmDialog의 mutation으로 넘길 수 있게 mutate와 같은 모양(변수, { onSuccess })을 받는다
  function pause(strategy: Strategy, options?: { onSuccess?: () => void }) {
    withActionFeedback(pauseMutation, strategy, '전략을 일시중지했습니다', options?.onSuccess)
  }

  function resume(strategy: Strategy, options?: { onSuccess?: () => void }) {
    withActionFeedback(resumeMutation, strategy, '전략을 재개했습니다', options?.onSuccess)
  }

  function remove(strategy: Strategy) {
    withActionFeedback(deleteMutation, strategy, '전략을 삭제했습니다', onDeleted)
  }

  function archive(strategy: Strategy) {
    withActionFeedback(archiveMutation, strategy, '전략을 종료했습니다', onArchived)
  }

  return {
    pause,
    resume,
    remove,
    archive,
    isPausing: pauseMutation.isPending,
    isResuming: resumeMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isArchiving: archiveMutation.isPending,
  }
}
