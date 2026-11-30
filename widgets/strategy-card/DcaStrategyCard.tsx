'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { fmtDate } from '@shared/lib/format'
import { Badge } from '@shared/ui/Badge'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@entities/meta'
import { earliestNextExecution, latestLastExecution, strategyStatusAccent, isScheduledStart, scheduledStartBadgeLabel } from '@entities/strategy'
import type { Strategy } from '@entities/strategy'

interface Props {
  accountId: string
  strategy: Strategy
  accountLabel?: string | ReactNode
}

// DCA 카드 — 미리보기(readiness·시드) 없이 설정 요약·다음 판정·최근 결과만 표시.
// 레이아웃은 사이클 카드(StrategyCard)와 같은 골격: 모바일 2행, PC는 배지·티커 헤더 + 정보 행 + 금액 푸터
export function DcaStrategyCard({ accountId, strategy, accountLabel }: Props) {
  const { labelOf } = useMeta()
  const { dca } = strategy // 서버가 dca를 누락해도 카드 셸은 렌더한다
  const rules = dca?.rules ?? []
  const buyCount = rules.filter(r => r.direction === 'BUY').length
  const sellCount = rules.length - buyCount
  const summary = dca && [
    ...(buyCount ? [`${labelOf('orderDirections', 'BUY')} ${buyCount}`] : []),
    ...(sellCount ? [`${labelOf('orderDirections', 'SELL')} ${sellCount}`] : []),
  ].join(' · ')
  const last = latestLastExecution(rules)
  const lastLabel = last
    ? `최근 ${labelOf('dcaExecutionStatuses', last.status)}${last.skipReason ? ` · ${labelOf('dcaSkipReasons', last.skipReason)}` : ''}`
    : null
  const next = earliestNextExecution(rules)
  const nextLabel = '다음 판정'
  // 배치는 운영중 전략만 주문한다 — 일시중지 중에는 날짜를 보이지 않는다
  const nextValue = strategy.status === 'PAUSED' ? '일시중지 중' : !next?.nextExecution ? '미정' : fmtDate(next.nextExecution.kstTradeDate)
  const scheduledStart = isScheduledStart(strategy)
  const statusLabel = strategy.status === 'ACTIVE' ? null : labelOf('strategyStatuses', strategy.status)
  const statusAccent = strategyStatusAccent(strategy.status)

  const typeLabel = labelOf('strategyTypes', strategy.type)
  // 유형 배지 크기는 사이클 카드(StrategyCard)와 같다 — 모바일 sm, PC md
  const badges = (typeBadge: ReactNode, badgeCls?: string) => (
    <>
      {typeBadge}
      {statusLabel && <Badge tone="neutral" size="sm" className={badgeCls}>{statusLabel}</Badge>}
      {lastLabel && <Badge tone="neutral" size="sm" className={badgeCls}>{lastLabel}</Badge>}
      {scheduledStart && (
        <Badge tone="none" size="sm" className={cn('bg-info-bg text-info', badgeCls)}>{scheduledStartBadgeLabel(strategy.startDate!)}</Badge>
      )}
    </>
  )
  const chevron = <ChevronRight className="size-4 text-muted-foreground group-hover:text-brand-fg-soft transition-colors shrink-0" />

  return (
    <Link
      href={`/accounts/${accountId}/strategies/${strategy.id}`}
      className="group relative block rounded-xl border border-border bg-card shadow-card hover:border-rose-300 hover:shadow-rose transition-[border-color,box-shadow,background-color] overflow-hidden active:bg-muted/40"
    >
      {statusAccent && (
        <span data-testid="strategy-status-strip" className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: statusAccent }} />
      )}

      {/* 모바일: 2행 레이아웃 */}
      <div className="flex flex-col gap-1.5 pl-5 pr-4 py-3 lg:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          {badges(<Badge tone="brand" size="sm" className="px-2.5">{typeLabel}</Badge>)}
          {/* PC는 정보 행에 따로 두지만 모바일은 2행 골격이라 배지 행에 둔다 */}
          {/* 일시중지는 상태 배지가 이미 말한다 */}
          {dca && strategy.status !== 'PAUSED' && <Badge tone="neutral" size="sm">{nextLabel} {nextValue}</Badge>}
          {accountLabel && <span className="ml-auto min-w-0 truncate text-xs font-semibold text-muted-foreground">{accountLabel}</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="shrink-0 font-bold text-base text-foreground">{strategy.ticker}</span>
          {summary && <span className="min-w-0 truncate text-sm font-semibold text-foreground">{summary}</span>}
          <span className="ml-auto shrink-0">{chevron}</span>
        </div>
      </div>

      {/* PC: 카드 형태 */}
      <div className="hidden lg:flex flex-col">
        <div className="pl-5 pr-4 pt-4 pb-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex flex-wrap items-center gap-1.5">{badges(<Badge tone="brand" size="md" className="h-[22px]">{typeLabel}</Badge>, 'h-[22px]')}</div>
            {accountLabel && <span className="ml-3 min-w-0 truncate text-xs font-semibold text-muted-foreground">{accountLabel}</span>}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-xl tracking-tight text-foreground leading-none">{strategy.ticker}</span>
            {/* 사이클 카드처럼 규칙 요약을 티커 바로 옆에 둔다 */}
            {summary && <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-foreground">{summary}</span>}
            {!dca && <span className="ml-auto shrink-0">{chevron}</span>}
          </div>
        </div>
        {dca && (
          <>
            <div className="flex items-center justify-between pl-5 pr-4 py-2.5 border-t border-border bg-muted/30">
              <span className="text-sm text-muted-foreground">{nextLabel}</span>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-foreground">{nextValue}</span>
                {chevron}
              </div>
            </div>
          </>
        )}
      </div>
    </Link>
  )
}
