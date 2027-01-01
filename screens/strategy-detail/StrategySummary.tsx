'use client'

import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { Strategy } from '@domains/strategy/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { fmtUsd } from '@shared/lib/format/money'
import { fmtDecimal, fmtPercent } from '@shared/lib/format/number'
import { todayKst } from '@shared/lib/format/date'
import { Amount } from '@shared/ui/Amount'
import { MeterBar } from '@shared/ui/MeterBar'
import { SummaryCard, SummaryCell } from './SummaryCard'
import { vrRampNotice } from './vrRamp'

export const UNSET = <span className="font-normal text-muted-foreground">미설정</span>

interface Props {
  strategy: Strategy
  preview: NextOrderPreview | undefined
  isLoadingPreview: boolean
}

export function StrategySummary({ strategy, preview, isLoadingPreview }: Props) {
  const { findStrategyType } = useMeta()
  const usesDivisionCount = (findStrategyType(strategy.type)?.divisionCounts?.length ?? 0) > 0
  return (
    <SummaryCard strategy={strategy} holdings={strategy.currentHoldings} avgPrice={strategy.avgPrice}>
      {strategy.vr ? <VrCells vr={strategy.vr} />
        : usesDivisionCount ? <RoundCells strategy={strategy} position={preview?.position ?? null} loading={isLoadingPreview} />
        : <SeedCells strategy={strategy} />}
    </SummaryCard>
  )
}

function VrCells({ vr }: { vr: NonNullable<Strategy['vr']> }) {
  const limitNotice = vrRampNotice(vr, todayKst()).poolLimitRate
  return (
    <>
      <SummaryCell
        label="Pool"
        value={vr.currentPool != null ? <Amount value={vr.currentPool} currency="USD" /> : UNSET}
        sub={<>한도 <Amount value={vr.poolLimit} currency="USD" /> ({fmtPercent(vr.poolLimitRate)}{limitNotice && `, ${limitNotice}`})</>}
      />
      <SummaryCell label="V값" value={<Amount value={vr.value} currency="USD" />} sub={`밴드 폭 ${vr.bandWidth}%`} />
    </>
  )
}

interface RoundCellsProps {
  strategy: Strategy
  position: NextOrderPreview['position'] | null
  loading: boolean
}

// 미리보기 오류·주문 없음 사유(skipReason)는 다음 주문 카드가 안내한다 — 여기서는 값만 "-"로 남긴다
function RoundCells({ strategy, position, loading }: RoundCellsProps) {
  const { divisionCount } = strategy
  return (
    <>
      <SummaryCell
        label="예수금"
        value={<Amount value={strategy.ledgerDeposit} currency="USD" />}
        sub={position && <>1회 매수 <Amount value={position.unitAmount} currency="USD" /></>}
      />
      <SummaryCell
        label="진행 회차"
        loading={loading && !position}
        value={position ? (
          <>
            {fmtDecimal(position.currentRound, 1)}
            {divisionCount != null && <span className="text-sm font-medium text-muted-foreground"> / {divisionCount}회</span>}
          </>
        ) : '-'}
        sub={position && (
          <>
            {divisionCount != null && <MeterBar percent={Math.min(100, (position.currentRound / divisionCount) * 100)} className="mb-1.5" fillClassName="bg-chart-1" />}
            목표가 ${fmtUsd(position.targetPrice)}
          </>
        )}
      />
    </>
  )
}

function SeedCells({ strategy }: { strategy: Strategy }) {
  return (
    <>
      <SummaryCell label="예수금" value={<Amount value={strategy.ledgerDeposit} currency="USD" />} />
      <SummaryCell label="사이클 시작 자산" value={strategy.initialDeposit != null ? <Amount value={strategy.initialDeposit} currency="USD" /> : UNSET} />
    </>
  )
}
