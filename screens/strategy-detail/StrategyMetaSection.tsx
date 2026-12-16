'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { KpiCard } from '@shared/ui/kpi-card/KpiCard'
import { seedBadgeClass } from '@domains/strategy/model/badges'
import { isScheduledStart, scheduledStartBadgeLabel } from '@domains/strategy/model/scheduled-start'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { cn } from '@shared/lib/utils'
import { fmtDate, fmtUsd, fmtDecimal, fmtPercent, todayKst } from '@shared/lib/format'
import { Badge } from '@shared/ui/Badge'
import { Amount } from '@shared/ui/Amount'
import type { Strategy } from '@domains/strategy/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { HoldingGrid } from './HoldingGrid'
import { recurringModeLabel } from './orderBannerCopy'

// DcaStrategyDetail의 TILE과 같은 값 크기 — 모바일 2열 값 칸(약 100~115px)에 금액이 넘치지 않게 한 그리드 안에서 통일
const TILE_VALUE = 'text-lg sm:text-xl lg:text-2xl tabular-nums break-keep'

interface Props {
  strategy: Strategy
  preview: NextOrderPreview | undefined
  isLoadingPreview: boolean
  isPreviewError: boolean
}

// 계좌 상세의 "계좌 요약"과 같은 틀 — 제목 있는 카드 안에 타일 그리드를 둔다. 상태 배지는 제목 오른쪽(상태 그룹)
export function StrategyInfoCard({ strategy, children }: { strategy: Strategy; children: React.ReactNode }) {
  const { labelOf } = useMeta()
  const scheduledStart = isScheduledStart(strategy) // startDate가 오늘 이후면 아직 매매 시작 전
  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="flex items-start justify-between gap-1 px-4 pb-3">
        <SectionTitle>전략 정보</SectionTitle>
        <div data-testid="strategy-status-group" className="flex flex-wrap items-center justify-end gap-2">
          {scheduledStart && (
            <Badge tone="none" size="md" className="bg-info-bg text-info">
              {scheduledStartBadgeLabel(strategy.startDate!)}
            </Badge>
          )}
          {strategy.isReverseMode && (
            <Badge tone="warn" size="md">리버스모드</Badge>
          )}
          {strategy.status !== 'ACTIVE' && (
            <Badge tone="neutral" size="lg">
              {labelOf('strategyStatuses', strategy.status)}
            </Badge>
          )}
        </div>
      </div>
      <div className="space-y-3 px-6 pb-6">{children}</div>
    </Surface>
  )
}

interface TopGridProps {
  strategy: Strategy
  cycleSeedLabel: string
}

/** "적립식($200.00)" — 금액 중간에서 끊기지 않게 "(" 앞에서만 줄바꿈 */
function RecurringModeValue({ label, amount }: { label: string; amount: number | null }) {
  if (amount == null) return <span className="font-bold">{label}</span>
  return (
    <span className="font-bold">
      {label}
      <wbr />
      <span className="whitespace-nowrap">
        (<Amount value={amount} currency="USD" />)
      </span>
    </span>
  )
}

function TopGrid({ strategy, cycleSeedLabel }: TopGridProps) {
  const { labelOf } = useMeta()
  const seedBadgeCls = seedBadgeClass(strategy.cycleSeedType)
  return (
    <div data-testid="strategy-meta-grid" className="grid grid-cols-2 gap-3">
      <KpiCard
        label="전략타입"
        value={<span className="inline-flex items-center font-bold">{labelOf('strategyTypes', strategy.type)}</span>}
        className="p-4 lg:p-5"
        valueClassName={TILE_VALUE}
      />
      {strategy.vr ? (
        <KpiCard
          label="운용 방식"
          value={<RecurringModeValue {...recurringModeLabel(strategy.vr.recurringAmount)} />}
          className="p-4 lg:p-5"
          valueClassName={TILE_VALUE}
        />
      ) : (
        <KpiCard
          label="다음 사이클"
          value={
            <Badge tone="none" size="md" className={cn('h-[28px] lg:h-[36px] text-base', seedBadgeCls)}>{cycleSeedLabel}</Badge>
          }
          className="p-4 lg:p-5"
          valueClassName={TILE_VALUE}
        />
      )}
    </div>
  )
}

function SummaryGrid({ strategy, usesDivisionCount }: { strategy: Strategy; usesDivisionCount: boolean }) {
  return (
    <div data-testid="strategy-summary-grid" className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-2">
      <KpiCard
        label={usesDivisionCount ? '분할' : '운용 방식'}
        value={<span className="inline-flex items-center font-bold">{usesDivisionCount ? `${strategy.divisionCount}분할` : '매매표'}</span>}
        className="p-4 lg:p-5"
        valueClassName={TILE_VALUE}
      />
      <KpiCard label="예수금" value={<Amount value={strategy.ledgerDeposit} currency="USD" />} valueClassName={TILE_VALUE} />
      {/* 모바일 2열에서 라벨·날짜가 두 줄로 넘어가는 칸은 한 줄 전체 폭으로 둔다(VR 시작일과 같은 방식) */}
      <KpiCard
        label="사이클 시작 자산"
        className="col-span-2 sm:col-span-1"
        value={
          strategy.initialDeposit != null ? (
            <span className="inline-flex items-center font-bold"><Amount value={strategy.initialDeposit} currency="USD" /></span>
          ) : (
            <span className="inline-flex items-center text-muted-foreground font-normal">미설정</span>
          )
        }
        valueClassName={TILE_VALUE}
      />
      <KpiCard label="시작일" value={strategy.startDate ? fmtDate(strategy.startDate) : '미설정'} className="col-span-2 sm:col-span-1" valueClassName={TILE_VALUE} />
    </div>
  )
}

// 오늘(KST)부터 롤오버 예정일까지 — 주 단위로 떨어지면 "N주 후", 아니면 "N일 후". 지났거나 오늘이면 "다음 사이클"(롤오버 대기)
export function rolloverIn(rolloverDate: string, today: string): string {
  const days = Math.round((Date.parse(rolloverDate) - Date.parse(today)) / 86_400_000)
  if (days <= 0) return '다음 사이클'
  return days % 7 === 0 ? `${days / 7}주 후` : `${days}일 후`
}

function VrGrid({ vr, startDate }: { vr: NonNullable<Strategy['vr']>; startDate: Strategy['startDate'] }) {
  // 다음 사이클에 램프로 바뀔 변화량 — 표시값이 달라질 때만 "2주 후 +1"로 알린다
  const until = vr.nextRolloverDate ? rolloverIn(vr.nextRolloverDate, todayKst()) : null
  const delta = (next: number | null | undefined, diff: (n: number) => number, unit = '') => {
    if (!until || next == null) return undefined
    const d = diff(next)
    return d === 0 ? undefined : `${until} ${d > 0 ? '+' : ''}${d}${unit}`
  }
  const gradientDelta = delta(vr.nextGradient, (n) => n - vr.gradient)
  const poolLimitRateDelta = delta(vr.nextPoolLimitRate, (n) => Math.round(n * 100) - Math.round(vr.poolLimitRate * 100), '%')
  return (
    <div data-testid="strategy-vr-grid" className="space-y-3">
      {/* 날짜(최대 약 182px, text-3xl)가 lg 4열·xl 반쪽 카드에 한 줄로 들어가지 않아 이 그리드만 lg에서도 2열로 둔다 */}
      <div className="grid grid-cols-2 gap-3">
        <KpiCard label="밴드 폭" value={`${vr.bandWidth}%`} valueClassName={TILE_VALUE} />
        <KpiCard label="주기" value={`${vr.intervalWeeks}주`} valueClassName={TILE_VALUE} />
        {/* 날짜는 모바일·xl(사이드 열) 반쪽 카드에 한 줄로 들어가지 않아 그 구간에서만 전체 폭으로 둔다 */}
        <KpiCard label="시작일" value={startDate ? fmtDate(startDate) : '미설정'} className="col-span-2 sm:col-span-1 xl:col-span-2" valueClassName={TILE_VALUE} />
        <KpiCard
          className="col-span-2 sm:col-span-1 xl:col-span-2"
          label="다음 사이클 시작"
          value={vr.nextRolloverDate ? fmtDate(vr.nextRolloverDate) : startDate ? '-' : '미설정'}
          valueClassName={TILE_VALUE}
        />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-2 gap-3">
        <KpiCard label="G값" value={`${vr.gradient}`} sub={gradientDelta} valueClassName={TILE_VALUE} />
        <KpiCard label="V값" value={<Amount value={vr.value} currency="USD" />} valueClassName={TILE_VALUE} />
        <KpiCard
          label="Pool"
          value={
            vr.currentPool != null ? (
              <Amount value={vr.currentPool} currency="USD" />
            ) : (
              <span className="inline-flex items-center text-muted-foreground font-normal">미설정</span>
            )
          }
          valueClassName={TILE_VALUE}
        />
        <KpiCard
          label="Pool 한도"
          value={<Amount value={vr.poolLimit} currency="USD" />}
          sub={`${fmtPercent(vr.poolLimitRate)}${poolLimitRateDelta ? `(${poolLimitRateDelta})` : ''}`}
          valueClassName={TILE_VALUE}
        />
      </div>
    </div>
  )
}

interface PositionGridProps {
  preview: NextOrderPreview | undefined
  isLoadingPreview: boolean
  isPreviewError: boolean
}

// 미리보기 오류·주문 없음 사유(skipReason)는 다음 주문 카드가 안내한다 — 그 외에 값이 없으면 타일을 '-'로 남긴다
function PositionGrid({ preview, isLoadingPreview, isPreviewError }: PositionGridProps) {
  const position = preview?.position ?? null
  if (!isLoadingPreview && (isPreviewError || preview?.skipReason)) return null
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-2 gap-3">
      {position ? (
        <>
          <KpiCard label="회차(T)" value={`${fmtDecimal(position.currentRound, 1)}회차`} valueClassName={TILE_VALUE} />
          <KpiCard label="단위금액(회)" value={<Amount value={position.unitAmount} currency="USD" />} valueClassName={TILE_VALUE} />
          <KpiCard label="기준가" value={`$${fmtUsd(position.referencePrice)}`} valueClassName={TILE_VALUE} />
          <KpiCard label="목표가" value={`$${fmtUsd(position.targetPrice)}`} valueClassName={TILE_VALUE} />
        </>
      ) : isLoadingPreview ? (
        <>
          <KpiCard label="회차(T)" skeleton valueClassName={TILE_VALUE} />
          <KpiCard label="단위금액(회)" skeleton valueClassName={TILE_VALUE} />
          <KpiCard label="기준가" skeleton valueClassName={TILE_VALUE} />
          <KpiCard label="목표가" skeleton valueClassName={TILE_VALUE} />
        </>
      ) : (
        <>
          <KpiCard label="회차(T)" value="-" valueClassName={TILE_VALUE} />
          <KpiCard label="단위금액(회)" value="-" valueClassName={TILE_VALUE} />
          <KpiCard label="기준가" value="-" valueClassName={TILE_VALUE} />
          <KpiCard label="목표가" value="-" valueClassName={TILE_VALUE} />
        </>
      )}
    </div>
  )
}

export function StrategyMetaSection({ strategy, preview, isLoadingPreview, isPreviewError }: Props) {
  const { labelOf, findStrategyType } = useMeta()
  const cycleSeedLabel = labelOf('cycleSeedTypes', strategy.cycleSeedType)
  const strategyTypeMeta = findStrategyType(strategy.type)
  const usesDivisionCount = (strategyTypeMeta?.divisionCounts?.length ?? 0) > 0

  return (
    <StrategyInfoCard strategy={strategy}>
      <TopGrid strategy={strategy} cycleSeedLabel={cycleSeedLabel} />

      {!strategy.vr && <SummaryGrid strategy={strategy} usesDivisionCount={usesDivisionCount} />}

      {/* VR 전용 KPI 그리드 — strategy.vr 존재 시에만 렌더 */}
      {strategy.vr && <VrGrid vr={strategy.vr} startDate={strategy.startDate} />}

      <HoldingGrid accountId={strategy.accountId} ticker={strategy.ticker} holdings={strategy.currentHoldings} avgPrice={strategy.avgPrice} gridClassName="xl:grid-cols-2" />

      {usesDivisionCount ? (
        <PositionGrid preview={preview} isLoadingPreview={isLoadingPreview} isPreviewError={isPreviewError} />
      ) : null}
    </StrategyInfoCard>
  )
}
