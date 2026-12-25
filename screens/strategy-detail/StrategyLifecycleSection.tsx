'use client'

import { useRef, type ComponentProps } from 'react'

import { Surface } from '@shared/ui/Surface'
import { CloseStrategyDialog } from './CloseStrategyDialog'
import { StrategyToggleButton, type StrategyToggleProps } from './StrategyToggleButton'

interface Props {
  /** 일시중지·재개 버튼. 다음 주문 카드가 재개 버튼을 가져가면 넘기지 않는다 */
  toggle?: StrategyToggleProps
  close: ComponentProps<typeof CloseStrategyDialog>
}

/** 일시중지·종료를 모으는 맨 아래 구역 — 헤더의 일상 행동(투자금·수정)과 떨어뜨려 실수로 누르지 않게 한다 */
export function StrategyLifecycleSection({ toggle, close }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  return (
    <Surface size="flush" className="overflow-hidden text-sm">
      <section aria-labelledby="strategy-lifecycle-title" className="space-y-3 p-4">
        <div className="space-y-1">
          {/* 일시중지 뒤 포커스를 받는 제목이라 SectionTitle 대신 손수 둔다(ui.md 구역 제목 예외) */}
          <h2 ref={titleRef} tabIndex={-1} id="strategy-lifecycle-title" className="text-base font-medium leading-snug outline-none lg:text-lg">전략 운영</h2>
          <p className="text-xs text-muted-foreground">{toggle ? '매매를 멈추거나 전략을 끝냅니다. 종료는 되돌릴 수 없습니다.' : '전략을 끝냅니다. 종료는 되돌릴 수 없습니다.'}</p>
        </div>
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-1">
          {toggle && <StrategyToggleButton {...toggle} fallbackFocusRef={titleRef} caption />}
          <CloseStrategyDialog {...close} />
        </div>
      </section>
    </Surface>
  )
}
