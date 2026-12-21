'use client'

import { useState } from 'react'
import type { AdminStrategy } from '@domains/admin/model/types'
import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { buttonVariants } from '@/components/ui/button-variants'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'

interface Props {
  accountId: string
  strategy: AdminStrategy
  // 확인 문구에 밝히는 대상 — 필터 조작과 섞여 다른 사용자의 전략을 멈추기 쉽다
  userLabel: string
  accountLabel: string
}

// 고른 전략의 현재 상태와 일시중지·재개. 사용자의 실제 자동매매를 멈추거나 다시 돌리는 조작이라 확인을 거친다
export function StrategyStatusControl({ accountId, strategy, userLabel, accountLabel }: Props) {
  const { labelOf } = useMeta()
  // 전역 규칙이 계좌 현황(/api/admin/accounts)을 다시 받고, 고른 사용자의 계좌·전략 목록(/api/admin/users 아래)도 더한다.
  // 일시중지는 오늘 미체결 주문을 취소하고 이상 징후의 일시중지 계좌도 바꾸므로 거래 목록·운영 로그도 다시 받는다
  // 실패 토스트는 전역 MutationCache가 띄운다
  const mutation = $api.useMutation('patch', '/api/admin/accounts/{accountId}/strategies/{strategyId}/status', {
    meta: { invalidates: ['/api/admin/users', '/api/admin/trades', '/api/admin/logs'] },
  })
  const [open, setOpen] = useState(false)
  // 다이얼로그 문구는 연 순간의 상태로 고정한다 — 성공하면 전략 목록이 먼저 갱신돼 닫히는 동안 일시중지↔재개가 뒤집히지 않게
  const [pausing, setPausing] = useState(false)
  const triggerLabel = strategy.status === 'ACTIVE' ? '전략 일시중지' : '전략 재개'
  const dialogLabel = pausing ? '전략 일시중지' : '전략 재개'
  const target = `${userLabel} 사용자의 ${accountLabel} 계좌에서 ${labelOf('strategyTypes', strategy.type)} · ${strategy.ticker} 전략`

  function handleOpenChange(next: boolean) {
    if (next) setPausing(strategy.status === 'ACTIVE')
    setOpen(next)
  }

  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">현재 전략 상태: {labelOf('strategyStatuses', strategy.status)}</p>
        {/* 종료는 되돌릴 수 없는 상태라 재개 버튼을 두지 않는다 */}
        {strategy.status !== 'ARCHIVED' && (
          <ConfirmDialog
            trigger={
              <button type="button" aria-disabled={mutation.isPending} onClick={blockTriggerWhile(mutation.isPending)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                {mutation.isPending ? '처리 중…' : triggerLabel}
              </button>
            }
            open={open}
            onOpenChange={handleOpenChange}
            destructive={pausing}
            title={`${dialogLabel}하시겠습니까?`}
            description={
              pausing
                ? `${target}의 자동 매매를 멈추고, 오늘 접수된 미체결 주문을 취소합니다. 취소에 실패한 주문은 남을 수 있습니다. 재개할 때까지 새 주문이 나가지 않습니다.`
                : `${target}의 자동 매매를 다시 시작합니다.`
            }
            confirmLabel={pausing ? '일시중지' : '재개'}
            mutation={mutation}
            variables={{
              params: { path: { accountId, strategyId: strategy.id } },
              body: { status: pausing ? 'PAUSED' : 'ACTIVE' },
            }}
          />
        )}
      </div>
    </div>
  )
}
