'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Strategy } from '@domains/strategy/model/types'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'

interface Props {
  strategy: Strategy
  /** 일시중지·재개 중 하나라도 진행 중이거나 보관·삭제 중이면 true — 트리거를 막는다 */
  blocked: boolean
  label: string
  pause: ConfirmMutation<Strategy>
  resume: ConfirmMutation<Strategy>
}

// 일시중지·재개 버튼 + 한 줄 설명 — 보관·삭제 버튼과 같은 열 구조라 부모는 items-start 그리드여야 한다.
// 일시중지는 서버가 오늘 미체결 주문까지 취소하므로 확인을 거친다(재개도 같은 흐름으로 맞춘다)
export function StrategyToggleButton({ strategy, blocked, label, pause, resume }: Props) {
  const [open, setOpen] = useState(false)
  // 연 순간의 상태로 고정한다 — 성공하면 전략 조회가 먼저 갱신돼 닫히는 동안 제목이 뒤집히지 않게
  const [active, setActive] = useState(strategy.status === 'ACTIVE')

  function handleOpenChange(next: boolean) {
    if (next) setActive(strategy.status === 'ACTIVE')
    setOpen(next)
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ConfirmDialog
        open={open}
        onOpenChange={handleOpenChange}
        title={active ? '전략을 일시중지하시겠습니까?' : '전략을 재개하시겠습니까?'}
        description={
          active
            ? `${strategy.ticker} 전략의 자동 매매를 멈추고, 오늘 접수된 미체결 주문을 취소합니다. 취소에 실패한 주문은 남을 수 있습니다. 재개할 때까지 새 주문이 나가지 않습니다.`
            : `${strategy.ticker} 전략의 자동 매매를 다시 시작합니다.`
        }
        confirmLabel={active ? '일시중지' : '재개'}
        cancelLabel="닫기"
        destructive={active}
        mutation={active ? pause : resume}
        variables={strategy}
        trigger={
          <Button variant="outline" size="sm" className="w-full" aria-disabled={blocked} onClick={blockTriggerWhile(blocked)}>
            {label}
          </Button>
        }
      />
      <p className="text-center text-xs text-muted-foreground">{strategy.status === 'ACTIVE' ? '미체결 주문 취소, 재개 가능' : '매매를 다시 시작'}</p>
    </div>
  )
}
