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
        hint="매도로 확정된 손익입니다. 진행 중인 사이클의 매도분도 포함하고, VR에서 승계한 보유분은 팔기 전까지 미실현으로 셉니다."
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
        hint="진행 중인 사이클을 시작할 때의 시가 평가액에 그 뒤 추가·인출한 금액을 더한 값입니다."
        className="col-span-2 min-w-0 p-4 sm:col-span-1 sm:p-5"
        valueClassName="text-lg sm:text-xl lg:text-2xl tabular-nums break-keep"
      />
    </div>
  )
}
