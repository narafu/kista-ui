import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { strategyStatusAccent } from '@domains/strategy/model/badges'
import { isScheduledStart, scheduledStartBadgeLabel } from '@domains/strategy/model/scheduled-start'
import type { Strategy } from '@domains/strategy/model/types'
import { Badge } from '@shared/ui/Badge'

export interface StrategyCardProps {
  accountId: string
  strategy: Strategy
  accountLabel?: ReactNode
}

interface Props extends StrategyCardProps {
  // 경고·오류 때 카드 전체를 감싸는 테두리 색
  orderBorderColor?: string
  // 유형·상태 배지 바로 뒤에 두는 배지 — 모바일·PC 공통
  badges?: ReactNode
  // badges: 그 폭에만 두는 배지, summary: 티커 옆 요약
  mobile: { badges?: ReactNode; summary?: ReactNode }
  pc: { badges?: ReactNode; summary?: ReactNode; trailing?: ReactNode }
  // PC 하단 정보 행(StrategyCardFooterRow)
  footer?: ReactNode
}

// 네 유형이 함께 쓰는 카드 틀 — 링크·상태 띠·주문 테두리, 유형·상태·시작예정 배지, 모바일 2행과 PC 카드 배치.
// 유형마다 다른 내용만 칸으로 받는다
export function StrategyCardShell({ accountId, strategy, accountLabel, orderBorderColor, badges, mobile, pc, footer }: Props) {
  const { labelOf } = useMeta()
  const statusAccent = strategyStatusAccent(strategy.status)
  const typeLabel = labelOf('strategyTypes', strategy.type)
  const statusBadge = strategy.status !== 'ACTIVE' && <Badge tone="neutral" size="sm">{labelOf('strategyStatuses', strategy.status)}</Badge>
  // startDate가 오늘 이후면 아직 매매 시작 전
  const scheduledBadge = isScheduledStart(strategy) && <Badge tone="info" size="sm">{scheduledStartBadgeLabel(strategy.startDate!)}</Badge>
  const chevron = <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-brand-fg-soft" />

  return (
    <Link
      href={`/accounts/${accountId}/strategies/${strategy.id}`}
      className="group relative block rounded-xl border border-border bg-card shadow-card hover:border-rose-300 hover:shadow-rose transition-[border-color,box-shadow,background-color] overflow-hidden active:bg-muted"
    >
      {/* 상태 액센트 스트립 — 정상(ACTIVE)은 표시하지 않는다 */}
      {statusAccent && (
        <span data-testid="strategy-status-strip" className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: statusAccent }} />
      )}
      {/* 주문 신호는 운영중일 때만 있어 왼쪽 상태 띠와 겹치지 않는다 */}
      {orderBorderColor && (
        <span
          data-testid="strategy-order-border-accent"
          className="pointer-events-none absolute inset-0 rounded-xl border-2"
          style={{ borderColor: orderBorderColor }}
        />
      )}

      {/* 모바일: 배지 + 계좌명 / 티커 + 요약 */}
      <div className="flex flex-col gap-1.5 pl-5 pr-4 py-3 lg:hidden">
        <div data-testid="strategy-card-mobile-top-row" className="flex flex-wrap items-center gap-1.5">
          <Badge tone="brand" size="sm" className="px-2.5">{typeLabel}</Badge>
          {statusBadge}
          {badges}
          {mobile.badges}
          {scheduledBadge}
          {accountLabel && <span className="ml-auto min-w-0 truncate text-xs font-semibold text-muted-foreground">{accountLabel}</span>}
        </div>
        <div data-testid="strategy-card-mobile-main-row" className="flex items-center gap-2">
          <span className="shrink-0 font-bold text-base text-foreground">{strategy.ticker}</span>
          {mobile.summary}
          <span className="ml-auto shrink-0">{chevron}</span>
        </div>
      </div>

      {/* PC: 배지 + 계좌명 / 티커 + 요약 / 정보 행 */}
      <div className="hidden lg:flex flex-col">
        <div className="pl-5 pr-4 pt-4 pb-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex flex-wrap items-center gap-1.5 *:h-[22px]">
              <Badge tone="brand" size="md">{typeLabel}</Badge>
              {statusBadge}
              {badges}
              {pc.badges}
              {scheduledBadge}
            </div>
            {accountLabel && <span className="ml-3 min-w-0 truncate text-xs font-semibold text-muted-foreground">{accountLabel}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-xl tracking-tight text-foreground leading-none">{strategy.ticker}</span>
            {pc.summary}
            <span className="ml-auto flex shrink-0 items-center gap-2">
              {pc.trailing}
              {chevron}
            </span>
          </div>
        </div>
        {footer}
      </div>
    </Link>
  )
}
