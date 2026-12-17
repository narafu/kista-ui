'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { fmtDecimal, fmtDate } from '@shared/lib/format'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { topOrderWarning } from '@domains/strategy/order/model/signal'
import type { OrderSignalTone } from '@domains/strategy/order/model/signal'
import type { OrderWarning } from '@domains/strategy/order/model/types'
import { seedBadgeClass, strategyStatusAccent } from '@domains/strategy/model/badges'
import { isScheduledStart, scheduledStartBadgeLabel } from '@domains/strategy/model/scheduled-start'
import type { Strategy } from '@domains/strategy/model/types'
import { Badge } from '@shared/ui/Badge'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import { DcaStrategyCard } from './DcaStrategyCard'
import { StrategyCardFooterRow } from './StrategyCardFooterRow'

interface Props {
  accountId: string
  strategy: Strategy
  accountLabel?: string | ReactNode
}

interface OrderSignal {
  color: string
  // 색만으로 전달하지 않도록 같은 판정의 텍스트를 함께 둔다 — 정상(접수됨)은 배지 없이 스크린리더 텍스트만
  tone: OrderSignalTone | null
  label: string
}

const TONE_COLOR = { error: 'var(--status-error)', warn: 'var(--warn)' } as const

// 미접수는 부족이 확인되지 않아도 최소 경고 처리해 "타 방향은 접수됨" 하나만 보고 초록으로 오인시키지 않는다.
// 배지는 한 줄 고정이라 메타 라벨(짧은 상태)만 보여주고 금액이 담긴 서버 문장(detail)은 상세 배너에 둔다
function getOrderSignal(warnings: OrderWarning[], hasTodayOrders: boolean, labelOf: (category: 'orderPreviewWarningCodes', code: string) => string): OrderSignal | null {
  const top = topOrderWarning(warnings)
  if (top) return { color: TONE_COLOR[top.tone], tone: top.tone, label: labelOf('orderPreviewWarningCodes', top.code) }
  if (hasTodayOrders) return { color: 'var(--status-ok)', tone: null, label: '오늘 주문 접수됨' }
  return null
}

// 정상(접수 완료)은 초록 테두리 대신 체크 + "접수됨" 배지로 알린다 — 테두리는 경고·오류에만 써서 눈에 띄게 한다
function OrderSignalBadge({ signal, className }: { signal: OrderSignal | null; className?: string }) {
  if (!signal) return null
  if (!signal.tone) {
    return (
      // span에 붙인 aria-label은 읽히지 않는 경우가 많다 — 보이는 글자는 숨기고 전체 문구를 sr-only로 둔다
      <Badge tone="ok" size="sm" className={cn('gap-1', className)}>
        <Check className="size-3" aria-hidden="true" />
        <span aria-hidden="true">접수됨</span>
        <span className="sr-only">{signal.label}</span>
      </Badge>
    )
  }
  return <Badge tone={signal.tone} size="sm" className={className}>{signal.label}</Badge>
}

interface LayoutProps {
  strategy: Strategy
  accountLabel?: string | ReactNode
  usesDivisionCount: boolean
  isVr: boolean
  scheduledStart: boolean
  typeLabel: string
  seedLabel: string
  seedBadgeCls: string
  statusLabel: string | null
  orderSignal: OrderSignal | null
}

function MobileLayout({ strategy, accountLabel, usesDivisionCount, isVr, scheduledStart, typeLabel, seedLabel, seedBadgeCls, statusLabel, orderSignal }: LayoutProps) {
  // 모바일: 2행 레이아웃
  return (
    <div className="flex flex-col gap-1.5 pl-5 pr-4 py-3 lg:hidden">
      {/* 1행: 배지 + 계좌명 */}
      <div data-testid="strategy-card-mobile-top-row" className="flex flex-wrap items-center gap-1.5">
        <Badge tone="brand" size="sm" className="px-2.5">{typeLabel}</Badge>
        {statusLabel && <Badge tone="neutral" size="sm">{statusLabel}</Badge>}
        <OrderSignalBadge signal={orderSignal} />
        {!isVr && <Badge tone="none" size="sm" className={seedBadgeCls}>{seedLabel}</Badge>}
        {strategy.isReverseMode && <Badge tone="warn" size="sm">리버스모드</Badge>}
        {scheduledStart && (
          <Badge tone="none" size="sm" className="bg-info-bg text-info">
            {scheduledStartBadgeLabel(strategy.startDate!)}
          </Badge>
        )}
        {accountLabel && (
          <span className="ml-auto min-w-0 truncate text-xs font-semibold text-muted-foreground">{accountLabel}</span>
        )}
      </div>
      {/* 2행: 티커 + 분할 + 회차 + 금액 */}
      <div data-testid="strategy-card-mobile-main-row" className="flex items-center gap-2">
        <span className="font-bold text-base text-foreground">{strategy.ticker}</span>
        {usesDivisionCount && (
          <Badge tone="neutral" size="sm" className="text-foreground">
            {strategy.divisionCount}분할
          </Badge>
        )}
        {/* VR 전략 compact V값 배지 */}
        {isVr && strategy.vr && (
          <Badge tone="neutral" size="sm" className="text-foreground">
            V <Amount value={strategy.vr.value} currency="USD" revealable={false} />
          </Badge>
        )}
        {usesDivisionCount && (strategy.currentRound ?? 0) > 0 && (
          <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-foreground">{fmtDecimal(strategy.currentRound!, 1)}회차</span>
        )}
        <ChevronRight className="ml-auto size-4 text-muted-foreground group-hover:text-brand-fg-soft transition-colors shrink-0" />
      </div>
    </div>
  )
}

function PcLayout({ strategy, accountLabel, usesDivisionCount, isVr, scheduledStart, typeLabel, seedLabel, seedBadgeCls, statusLabel, orderSignal }: LayoutProps) {
  // PC: 카드 형태
  return (
    <div className="hidden lg:flex flex-col">
      <div className="pl-5 pr-4 pt-4 pb-3">
        {/* 배지 row + 계좌명 우측 */}
        <div className="flex items-center justify-between mb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="brand" size="md" className="h-[22px]">{typeLabel}</Badge>
            {statusLabel && <Badge tone="neutral" size="sm" className="h-[22px]">{statusLabel}</Badge>}
            <OrderSignalBadge signal={orderSignal} className="h-[22px]" />
            {usesDivisionCount && (
              <Badge tone="neutral" size="sm" className="h-[22px] text-foreground">
                {strategy.divisionCount}분할
              </Badge>
            )}
            {/* VR 전략 compact V값 배지 */}
            {isVr && strategy.vr && (
              <Badge tone="neutral" size="sm" className="h-[22px] text-foreground">
                V <Amount value={strategy.vr.value} currency="USD" revealable={false} />
              </Badge>
            )}
            {strategy.isReverseMode && (
              <Badge tone="warn" size="sm" className="h-[22px]">리버스모드</Badge>
            )}
            {scheduledStart && (
              <Badge tone="none" size="sm" className="h-[22px] bg-info-bg text-info">
                {scheduledStartBadgeLabel(strategy.startDate!)}
              </Badge>
            )}
          </div>
          {accountLabel && (
            <span className="ml-3 min-w-0 truncate text-xs font-semibold text-muted-foreground">{accountLabel}</span>
          )}
        </div>
        {/* 티커 + 회차 */}
        <div className="flex items-center justify-between">
          <span className="font-bold text-xl tracking-tight text-foreground leading-none">
            {strategy.ticker}
          </span>
          {usesDivisionCount && (strategy.currentRound ?? 0) > 0 && (
            <span className="ml-auto shrink-0 whitespace-nowrap text-sm font-semibold text-foreground">{fmtDecimal(strategy.currentRound!, 1)}회차</span>
          )}
          <ChevronRight className="ml-2 size-4 text-muted-foreground group-hover:text-brand-fg-soft transition-colors shrink-0" />
        </div>
      </div>
      {/* 하단 정보 행 — VR은 다음 사이클 시작일(상세와 같은 vr.nextRolloverDate), 그 외는 다음 사이클 시드 */}
      {isVr ? (
        <StrategyCardFooterRow label="다음 사이클 시작">
          <span className="whitespace-nowrap text-sm font-semibold text-foreground">
            {strategy.vr?.nextRolloverDate ? fmtDate(strategy.vr.nextRolloverDate) : strategy.startDate ? '-' : '미설정'}
          </span>
        </StrategyCardFooterRow>
      ) : (
        <StrategyCardFooterRow label="다음 사이클">
          <Badge tone="none" size="sm" className={seedBadgeCls}>{seedLabel}</Badge>
        </StrategyCardFooterRow>
      )}
    </div>
  )
}

function CycleStrategyCard({ accountId, strategy, accountLabel }: Props) {
  const { findStrategyType, labelOf } = useMeta()
  const { data: preview } = $api.useQuery('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategy.id } } })
  const usesDivisionCount = (findStrategyType(strategy.type)?.divisionCounts?.length ?? 0) > 0
  const isVr = strategy.vr != null // VR 전략 여부 — vr 필드 존재 여부로 판정
  const scheduledStart = isScheduledStart(strategy) // startDate가 오늘 이후면 아직 매매 시작 전
  const seedLabel = labelOf('cycleSeedTypes', strategy.cycleSeedType)
  const seedBadgeCls = seedBadgeClass(strategy.cycleSeedType)
  const statusLabel = strategy.status === 'ACTIVE' ? null : labelOf('strategyStatuses', strategy.status)
  const statusAccent = strategyStatusAccent(strategy.status)
  // 부족·미접수 판정은 서버 warnings가 SSOT — marketSession(장 시간대)이 아니라 이 전략의 실제 주문 시도 결과 기준이다
  const hasTodayOrders = (preview?.todayOrders ?? []).length > 0
  // 미리보기는 일시중지 중에도 계획·부족 판정을 내려준다 — 실행되지 않을 주문의 경고를 띄우지 않도록 운영중일 때만 표시 (NextOrderCard와 동일)
  const orderSignal = strategy.status === 'ACTIVE' ? getOrderSignal(preview?.warnings ?? [], hasTodayOrders, labelOf) : null

  const layoutProps: LayoutProps = { strategy, accountLabel, usesDivisionCount, isVr, scheduledStart, typeLabel: labelOf('strategyTypes', strategy.type), seedLabel, seedBadgeCls, statusLabel, orderSignal }

  return (
    <Link
      href={`/accounts/${accountId}/strategies/${strategy.id}`}
      className="group relative block rounded-xl border border-border bg-card shadow-card hover:border-rose-300 hover:shadow-rose transition-[border-color,box-shadow,background-color] overflow-hidden active:bg-muted"
    >
      {/* 상태 액센트 스트립 — 정상(ACTIVE)은 표시하지 않는다 */}
      {statusAccent && (
        <span
          data-testid="strategy-status-strip"
          className="absolute left-0 top-0 bottom-0 w-[3px]"
          style={{ background: statusAccent }}
        />
      )}
      {/* 경고·오류만 카드 전체를 테두리로 감싼다(주문 신호는 운영중일 때만 있어 왼쪽 상태 띠와 겹치지 않는다) */}
      {orderSignal?.tone && (
        <span
          data-testid="strategy-order-border-accent"
          className="pointer-events-none absolute inset-0 rounded-xl border-2"
          style={{ borderColor: orderSignal.color }}
        />
      )}

      <MobileLayout {...layoutProps} />

      <PcLayout {...layoutProps} />
    </Link>
  )
}

// DCA 카드는 주문 신호 없이 다음 판정일만 보인다(제품 결정 D10, 서버 미리보기는 DCA도 지원) — 미리보기 훅이 실행되기 전에 래퍼에서 분기한다
export function StrategyCard(props: Props) {
  const { strategy } = props
  if (strategy.type === 'DCA') {
    return <DcaStrategyCard {...props} />
  }
  return <CycleStrategyCard {...props} />
}
