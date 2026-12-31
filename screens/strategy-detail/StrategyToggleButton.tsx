'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import type { Strategy } from '@domains/strategy/model/types'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { focusIfLost } from '@shared/ui/focusIfLost'

interface Props {
  strategy: Strategy
  /** 일시중지·재개 중 하나라도 진행 중이거나 보관·삭제 중이면 true — 트리거를 막는다 */
  blocked: boolean
  label: string
  /** "전략 운영"에서 종료 버튼과 나란히 설 때 — 열을 채우고 한 줄 설명을 단다 */
  caption?: boolean
  pause: ConfirmMutation<Strategy>
  resume: ConfirmMutation<Strategy>
  /** 일시중지·재개로 버튼이 다른 구역으로 옮겨 가며 사라질 때 포커스를 받을 그 구역 제목 */
  fallbackFocusRef: RefObject<HTMLElement | null>
}

/** 버튼이 놓이는 자리와 무관한 부분 — useStrategyLifecycle이 만든다 */
export type StrategyToggleProps = Omit<Props, 'caption' | 'fallbackFocusRef'>

// 일시중지·재개 버튼 — 운영 중이면 맨 아래 "전략 운영"에, 일시중지면 다음 주문 카드의 안내 아래에 놓인다(DCA는 늘 "전략 운영").
// 일시중지는 서버가 오늘 미체결 주문까지 취소하므로 확인을 거친다(재개도 같은 흐름으로 맞춘다)
export function StrategyToggleButton({ strategy, blocked, label, caption = false, pause, resume, fallbackFocusRef }: Props) {
  const [open, setOpen] = useState(false)
  // 연 순간의 상태로 고정한다 — 성공하면 전략 조회가 먼저 갱신돼 닫히는 동안 제목이 뒤집히지 않게
  const [active, setActive] = useState(strategy.status === 'ACTIVE')

  // 여기서 확인을 눌러 버튼이 옮겨 갈 때만 포커스를 옮긴다 — 다른 탭·체결 알림으로 상태가 바뀐 것이면 읽던 화면을 움직이지 않는다
  const confirmed = useRef(false)
  useEffect(() => () => {
    if (confirmed.current) focusFallback(fallbackFocusRef)
  }, [fallbackFocusRef])
  const { isPending, mutate } = active ? pause : resume
  const mutation: ConfirmMutation<Strategy> = {
    isPending,
    mutate: (variables, options) => {
      confirmed.current = true
      mutate(variables, options)
    },
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      setActive(strategy.status === 'ACTIVE')
      confirmed.current = false
    }
    setOpen(next)
  }

  const button = (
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
      mutation={mutation}
      variables={strategy}
      trigger={
        <Button variant="outline" size="sm" className={caption ? 'w-full' : 'min-w-28'} aria-disabled={blocked} onClick={blockTriggerWhile(blocked)}>
          {label}
        </Button>
      }
    />
  )
  if (!caption) return button
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {button}
      <p className="text-center text-xs text-muted-foreground">{strategy.status === 'ACTIVE' ? '미체결 주문 취소, 재개 가능' : '매매를 다시 시작'}</p>
    </div>
  )
}

function focusFallback(ref: RefObject<HTMLElement | null>) {
  focusIfLost(ref.current)
}
