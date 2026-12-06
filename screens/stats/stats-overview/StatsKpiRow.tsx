import { KpiCard } from '@shared/ui/kpi-card/KpiCard'
import { pnlTextClass, roundMoney } from '@shared/lib/format'
import { Amount } from '@shared/ui/Amount'
import type { Currency } from '@shared/lib/api-schema'
import { cn } from '@shared/lib/utils'
import type { StatsSummary } from '@domains/stats/model/types'

interface Props {
  summary: StatsSummary
  currency: Currency
}

export function StatsKpiRow({ summary, currency }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      <KpiCard
        label="실현손익"
        value={<Amount value={summary.totalRealizedPnl} currency={currency} signed />}
        sub="매도 확정분 · 진행 중 매도 포함 (VR 승계 보유분은 매도 전 미실현)"
        className="col-span-2 min-w-0 p-4 sm:col-span-1 sm:p-5"
        valueClassName={cn('text-lg sm:text-xl lg:text-2xl tabular-nums break-keep', pnlTextClass(roundMoney(summary.totalRealizedPnl, currency)))}
      />
      <KpiCard
        label="미실현 평가손익"
        value={<Amount value={summary.totalUnrealizedPnl} currency={currency} signed />}
        sub={`진행 중 사이클 ${summary.totalActiveCycleCount}개`}
        className="col-span-2 min-w-0 p-4 sm:col-span-1 sm:p-5"
        valueClassName={cn('text-lg sm:text-xl lg:text-2xl tabular-nums break-keep', pnlTextClass(roundMoney(summary.totalUnrealizedPnl, currency)))}
      />
      <KpiCard
        label="운용 원금"
        value={<Amount value={summary.activePrincipal} currency={currency} />}
        sub="진행 중 사이클 개장 시가 평가 + 추가·인출"
        className="col-span-2 min-w-0 p-4 sm:col-span-1 sm:p-5"
        valueClassName="text-lg sm:text-xl lg:text-2xl tabular-nums break-keep"
      />
    </div>
  )
}
