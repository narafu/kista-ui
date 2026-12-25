'use client'

import { useEffect, useRef, type ComponentProps } from 'react'

import { Surface } from '@shared/ui/Surface'
import { CloseStrategyDialog } from './CloseStrategyDialog'
import { focusIfLost } from './focusIfLost'
import { LeftoverOrdersNotice } from './LeftoverOrdersNotice'
import { StrategyToggleButton, type StrategyToggleProps } from './StrategyToggleButton'
import { canRetryCancel, type LeftoverOrdersState } from './useLeftoverOrders'

interface Props {
  /** 일시중지·재개 버튼. 다음 주문 카드가 재개 버튼을 가져가면 넘기지 않는다 */
  toggle?: StrategyToggleProps
  close: ComponentProps<typeof CloseStrategyDialog>
  broker: string | undefined
  leftoverOrders: LeftoverOrdersState & { blocked: boolean }
}

/** 일시중지·종료를 모으는 맨 아래 구역 — 헤더의 일상 행동(투자금·수정)과 떨어뜨려 실수로 누르지 않게 한다 */
export function StrategyLifecycleSection({ toggle, close, broker, leftoverOrders }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const { leftover, isCancelling, blocked, retry } = leftoverOrders
  // "다시 취소"가 끝나 누른 버튼이 사라지면(모두 취소·키 문제만 남음) 구역 제목으로 포커스를 옮긴다. 다른 동작으로 사라진 것은 건드리지 않는다
  const retried = useRef(false)
  const canRetry = canRetryCancel(leftover)
  useEffect(() => {
    if (isCancelling || !retried.current) return
    retried.current = false
    if (!canRetry) focusIfLost(titleRef.current)
  }, [isCancelling, canRetry])
  return (
    <Surface size="flush" className="overflow-hidden text-sm">
      <section aria-labelledby="strategy-lifecycle-title" className="space-y-3 p-4">
        <div className="space-y-1">
          {/* 일시중지 뒤 포커스를 받는 제목이라 SectionTitle 대신 손수 둔다(ui.md 구역 제목 예외) */}
          <h2 ref={titleRef} tabIndex={-1} id="strategy-lifecycle-title" className="text-base font-medium leading-snug outline-none lg:text-lg">전략 운영</h2>
          <p className="text-xs text-muted-foreground">{toggle ? '매매를 멈추거나 전략을 끝냅니다. 종료는 되돌릴 수 없습니다.' : '전략을 끝냅니다. 종료는 되돌릴 수 없습니다.'}</p>
        </div>
        {leftover && (
          <LeftoverOrdersNotice
            leftover={leftover}
            broker={broker}
            isCancelling={isCancelling}
            blocked={blocked}
            onRetry={() => {
              retried.current = true
              retry()
            }}
          />
        )}
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-1">
          {toggle && <StrategyToggleButton {...toggle} fallbackFocusRef={titleRef} caption />}
          <CloseStrategyDialog {...close} />
        </div>
      </section>
    </Surface>
  )
}
