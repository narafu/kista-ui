import { KpiCard } from '@shared/ui/kpi-card/KpiCard'
import { fmtUsd, fmtSignedPercent, pnlTextClass } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import type { BacktestDcaStats, BacktestSummary } from '@domains/strategy/backtest/model/types'

interface Props {
  summary: BacktestSummary
  dca: BacktestDcaStats
}

// BacktestSummaryCards와 같은 크기·줄바꿈 규칙
const CARD_CLASS = 'min-w-0'
const VALUE_CLASS = 'text-lg sm:text-xl lg:text-2xl tabular-nums break-keep'

// DCA 결과 요약 — 넣은 돈 대비 결과(원금 대비 수익률)와, 입금 효과를 뺀 운용 성과(시간가중 수익률·낙폭)를 나란히 둔다.
// 서버 summary의 수익률·MDD는 DCA에서 시간가중 지수 기준이다(decisions.md "DCA 백테스트" D2)
export function DcaBacktestSummaryCards({ summary, dca }: Props) {
  const card = (label: string, value: string, valueClassName?: string, sub?: string) => (
    <KpiCard label={label} value={value} sub={sub} className={CARD_CLASS} valueClassName={cn(VALUE_CLASS, valueClassName)} />
  )
  const principalRate = dca.principalReturnRate
  const deposited = dca.cashFlowMode === 'DEPOSIT_PER_ROUND' ? `회차 입금 $${fmtUsd(dca.totalDeposited)}` : undefined

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {card('최종 자산', `$${fmtUsd(summary.finalAsset)}`, undefined, deposited)}
      {/* 원금이 0이면(보유 주식만으로 시작 등) 서버가 null로 준다 */}
      {card('원금 대비 수익률', fmtSignedPercent(principalRate), principalRate != null ? pnlTextClass(principalRate) : undefined, principalRate == null ? '원금 없음' : '넣은 돈 대비')}
      {card('시간가중 수익률', fmtSignedPercent(summary.totalReturnRate), pnlTextClass(summary.totalReturnRate), '입금 효과 제외')}
      {/* 낙폭은 항상 0 이하라 손익색을 칠하지 않는다 */}
      {card('최대 낙폭', fmtSignedPercent(summary.mdd), undefined, '입금 효과 제외')}
      {card('평균 매입 단가', dca.averageBuyPrice != null ? `$${fmtUsd(dca.averageBuyPrice)}` : '-', undefined, `매수 ${dca.totalBuyQuantity}주`)}
      {card('판정 회차', `${dca.roundCount}회`, undefined, `주문 ${dca.orderedCount} · 체결 ${dca.filledCount} · 미체결 ${dca.unfilledCount}`)}
    </div>
  )
}
