import type { ReactNode } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { isScheduledStart, scheduledStartBadgeLabel } from '@domains/strategy/model/scheduled-start'
import type { Strategy } from '@domains/strategy/model/types'
import { cn } from '@shared/lib/utils'
import { Badge } from '@shared/ui/Badge'
import { KPI_TILE_VALUE_CLASS } from '@shared/ui/kpi-card/KpiCard'
import { Surface } from '@shared/ui/Surface'
import { HoldingSummary } from './HoldingSummary'

interface SummaryCardProps {
  strategy: Strategy
  holdings: number | null | undefined
  avgPrice: number | null | undefined
  /** 유형별 숫자 두 칸(SummaryCell) */
  children: ReactNode
}

/**
 * 전략 상세 맨 위의 핵심 숫자 카드 — 보유 평가(가장 크게)와 유형별 숫자 두 칸.
 * 모바일은 보유 평가가 한 줄을 다 쓰고 나머지 둘이 아래에 나란히 놓인다. 그 밖의 값은 StrategyInfoCard의 작은 목록이 맡는다
 */
export function SummaryCard({ strategy, holdings, avgPrice, children }: SummaryCardProps) {
  return (
    <Surface as="section" size="flush" aria-label="핵심 숫자" data-testid="strategy-summary" className="grid grid-cols-2 overflow-hidden xl:grid-cols-[5fr_4fr_4fr]">
      <div className="col-span-2 p-4 xl:col-span-1 xl:px-6 xl:py-5">
        <HoldingSummary accountId={strategy.accountId} ticker={strategy.ticker} holdings={holdings} avgPrice={avgPrice} badges={<StatusBadges strategy={strategy} />} />
      </div>
      {children}
    </Surface>
  )
}

function StatusBadges({ strategy }: { strategy: Strategy }) {
  const { labelOf } = useMeta()
  return (
    <div data-testid="strategy-status-group" className="flex flex-wrap items-center justify-end gap-2">
      {isScheduledStart(strategy) && <Badge tone="info" size="md">{scheduledStartBadgeLabel(strategy.startDate!)}</Badge>}
      {strategy.isReverseMode && <Badge tone="warn" size="md">리버스모드</Badge>}
      {strategy.status !== 'ACTIVE' && <Badge tone="neutral" size="md">{labelOf('strategyStatuses', strategy.status)}</Badge>}
    </div>
  )
}

interface CellProps {
  label: string
  value: ReactNode
  sub?: ReactNode
  loading?: boolean
}

export function SummaryCell({ label, value, sub, loading = false }: CellProps) {
  return (
    <div className="min-w-0 border-t border-border p-4 not-last:border-r xl:border-t-0 xl:border-l xl:px-6 xl:py-5 xl:not-last:border-r-0">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <div className={cn('mt-0.5 font-bold leading-tight text-foreground', KPI_TILE_VALUE_CLASS)}>
        {loading ? <Skeleton className="h-7 w-20" /> : value}
      </div>
      {!loading && sub && <div className="mt-1.5 text-sm text-muted-foreground tabular-nums">{sub}</div>}
    </div>
  )
}
