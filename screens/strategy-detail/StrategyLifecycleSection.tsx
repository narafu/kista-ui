import type { ReactNode } from 'react'

import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

/** 일시중지·종료를 모으는 맨 아래 구역 — 헤더의 일상 행동(투자금·수정)과 떨어뜨려 실수로 누르지 않게 한다. 자식은 2열로 놓인다 */
export function StrategyLifecycleSection({ children }: { children: ReactNode }) {
  return (
    <Surface size="flush" className="overflow-hidden text-sm">
      <section aria-labelledby="strategy-lifecycle-title" className="space-y-3 p-5">
        <div className="space-y-1">
          <SectionTitle id="strategy-lifecycle-title">전략 운영</SectionTitle>
          <p className="text-xs text-muted-foreground">매매를 멈추거나 전략을 끝냅니다. 종료는 되돌릴 수 없습니다.</p>
        </div>
        <div className="grid grid-cols-2 items-start gap-x-3 gap-y-1">{children}</div>
      </section>
    </Surface>
  )
}
