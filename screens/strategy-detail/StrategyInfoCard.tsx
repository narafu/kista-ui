'use client'

import type { ReactNode } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { cycleRestartLabel } from '@domains/strategy/model/badges'
import type { Strategy } from '@domains/strategy/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { fmtUsd } from '@shared/lib/format/money'
import { fmtDate, todayKst } from '@shared/lib/format/date'
import { Amount } from '@shared/ui/Amount'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'
import { recurringModeLabel } from './orderBannerCopy'
import { UNSET } from './StrategySummary'
import { vrRampNotice } from './vrRamp'

interface Props {
  strategy: Strategy
  preview: NextOrderPreview | undefined
  isLoadingPreview: boolean
}

/** 자주 바뀌지 않는 설정값과 보조 숫자 — 핵심 숫자(StrategySummary)와 비중을 나누려고 작은 목록으로 둔다 */
export function StrategyInfoCard({ strategy, preview, isLoadingPreview }: Props) {
  const { findStrategyType } = useMeta()
  const usesDivisionCount = (findStrategyType(strategy.type)?.divisionCounts?.length ?? 0) > 0
  return (
    <Surface size="compact" className="space-y-3 text-sm">
      <SectionTitle>전략 정보</SectionTitle>
      <dl data-testid="strategy-info" className="divide-y divide-border border-t border-border">
        {strategy.vr ? <VrRows vr={strategy.vr} startDate={strategy.startDate} />
          : usesDivisionCount ? <RoundRows strategy={strategy} preview={preview} loading={isLoadingPreview} />
          : <SheetRows strategy={strategy} />}
        <InfoRow label="시작일">{strategy.startDate ? fmtDate(strategy.startDate) : UNSET}</InfoRow>
      </dl>
    </Surface>
  )
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right font-semibold tabular-nums break-keep">{children}</dd>
    </div>
  )
}

function RoundRows({ strategy, preview, loading }: { strategy: Strategy; preview: NextOrderPreview | undefined; loading: boolean }) {
  const position = preview?.position
  return (
    <>
      <InfoRow label="기준가">{position ? `$${fmtUsd(position.referencePrice)}` : loading ? <Skeleton className="h-4 w-16" /> : '-'}</InfoRow>
      <InfoRow label="분할">{strategy.divisionCount != null ? `${strategy.divisionCount}분할` : '-'}</InfoRow>
      <InfoRow label="다음 사이클">{cycleRestartLabel(strategy)}</InfoRow>
      <InfoRow label="사이클 시작 자산">{strategy.initialDeposit != null ? <Amount value={strategy.initialDeposit} currency="USD" /> : UNSET}</InfoRow>
    </>
  )
}

function SheetRows({ strategy }: { strategy: Strategy }) {
  return (
    <>
      <InfoRow label="운용 방식">매매표</InfoRow>
      <InfoRow label="다음 사이클">{cycleRestartLabel(strategy)}</InfoRow>
    </>
  )
}

function VrRows({ vr, startDate }: { vr: NonNullable<Strategy['vr']>; startDate: Strategy['startDate'] }) {
  const recurring = recurringModeLabel(vr.recurringAmount)
  const gradientNotice = vrRampNotice(vr, todayKst()).gradient
  return (
    <>
      <InfoRow label="다음 사이클 시작">{vr.nextRolloverDate ? fmtDate(vr.nextRolloverDate) : startDate ? '-' : UNSET}</InfoRow>
      <InfoRow label="주기">{vr.intervalWeeks}주</InfoRow>
      <InfoRow label="운용 방식">
        {recurring.label}
        {/* 금액 중간에서 끊기지 않게 "(" 앞에서만 줄을 바꾼다 */}
        {recurring.amount != null && <><wbr /><span className="whitespace-nowrap">(<Amount value={recurring.amount} currency="USD" />)</span></>}
      </InfoRow>
      <InfoRow label="G값">{vr.gradient}{gradientNotice && `(${gradientNotice})`}</InfoRow>
    </>
  )
}
