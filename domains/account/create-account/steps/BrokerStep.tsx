'use client'

import { FlaskConical, Landmark, TrendingUp } from 'lucide-react'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { BrokerCode } from '@domains/account/model/types'
import { isMockBroker } from '@shared/lib/api-schema'
import { StepHeading, type StepHeadingRef } from './StepHeading'

interface Props {
  headingRef?: StepHeadingRef
  onSelect: (broker: BrokerCode) => void
}

// 아이콘·설명 문구는 UI 전용 — 순서·라벨은 API(meta.brokers)에서 수신하되 모의계좌는 항상 맨 뒤
const BROKER_UI: Record<string, { description: string; Icon: React.ComponentType<{ className?: string }> }> = {
  TOSS: { description: 'Client ID / Client Secret 방식', Icon: TrendingUp },
  MERITZ: { description: 'App Key / App Secret 방식', Icon: Landmark },
  MOCK: { description: '실제 자금 없이 매매를 체험합니다', Icon: FlaskConical },
}

export function BrokerStep({ headingRef, onSelect }: Props) {
  const { meta } = useMeta()
  const enabledBrokers = meta.brokers.filter(({ enabled }) => enabled)
    .sort((a, b) => Number(isMockBroker(a.code)) - Number(isMockBroker(b.code)))

  return (
    <div className="flex flex-col gap-6">
      <StepHeading headingRef={headingRef} title="증권사 선택">연결할 증권사를 선택하세요.</StepHeading>
      <div className="flex flex-col gap-3">
        {enabledBrokers.length === 0 && (
          <p className="rounded-sm border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
            현재 등록 가능한 증권사가 없습니다.
          </p>
        )}
        {enabledBrokers.map(({ code, label }) => {
          const ui = BROKER_UI[code]
          if (!ui) return null
          const { description, Icon } = ui
          // 누르면 바로 다음 단계로 가는 액션 카드 — SelectionCard는 aria-pressed(선택 상태)를 강제해 의미가 맞지 않는다.
          // hover는 AccountCard·StrategyCard 링크 카드와 같은 패턴
          return (
            <button
              key={code}
              type="button"
              onClick={() => onSelect(code as BrokerCode)}
              className="flex items-center gap-4 w-full rounded-xl border border-border bg-card p-5 text-left hover:border-rose-300 hover:shadow-rose transition-[border-color,box-shadow]"
            >
              <div className="size-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Icon className="size-5 text-rose-600" />
              </div>
              <div>
                <p className="font-semibold text-sm">{label}</p>
                <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
