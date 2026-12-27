'use client'

import { toast } from 'sonner'
import type { MutationLike } from '@shared/ui/form/useAppForm'
import { useCreateStrategyMutation, useReconfigureDcaMutation, useUpdateStrategyMutation } from '@domains/strategy/hooks/useStrategyMutations'
import type { Strategy } from '@domains/strategy/model/types'
import type { StrategySubmission } from './strategySubmission'

// 전략 폼의 저장 — 제출 종류(등록·수정·DCA 규칙 재설정)로 mutation을 고르고, 저장 뒤 안내 토스트를 띄운다
export function useStrategySave(accountId: string, initial: Strategy | undefined): MutationLike<StrategySubmission> {
  // hook의 onSuccess(캐시 갱신)가 끝난 뒤 불린다 — 이동(onSuccess)은 useAppForm onDone이 한 번 한다
  const handleSaved = (saved?: Strategy) => {
    toast.success(initial ? '전략을 수정했습니다' : '전략을 등록했습니다')
    // 오늘 시작인데 오늘 개장 배치(개장 시각) 이후 등록 — 동작은 그대로, 오늘 밤 장 시작 주문이 나가지 않음만 안내(DCA는 안내하지 않았다)
    if (!initial && saved?.type !== 'DCA' && saved?.todayOpenBatchMissed) {
      toast.info('오늘 개장 배치가 이미 지나 오늘 밤 장 시작 주문은 나가지 않습니다. 장 시작 주문은 다음 거래일부터 자동으로 나갑니다.', { duration: 10000 })
    }
  }
  const create = useCreateStrategyMutation(handleSaved)
  const update = useUpdateStrategyMutation(handleSaved)
  const reconfigure = useReconfigureDcaMutation(handleSaved)
  // 제출 종류(kind)로 mutation을 고른다 — 바디는 스펙 요청 타입이 아니라 빌더 결과라 좁히지 않는다
  return {
    // 성공 뒤 화면이 넘어가는 동안에도 잠근다 — 다시 누르면 한 번 더 저장한다
    isPending: [create, update, reconfigure].some((m) => m.isPending || m.isSuccess),
    mutate: (s, options) => {
      if (s.kind === 'dca-config') reconfigure.mutate({ params: { path: { id: initial!.id } }, body: s.body }, options)
      else if (s.kind === 'update') update.mutate({ params: { path: { id: initial!.id } }, body: s.body as never }, options)
      else create.mutate({ params: { path: { accountId } }, body: s.body as never }, options)
    },
  }
}
