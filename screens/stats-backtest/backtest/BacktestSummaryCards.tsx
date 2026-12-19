import { KpiCard, KPI_TILE_VALUE_CLASS } from '@shared/ui/kpi-card/KpiCard'
import { fmtUsd, fmtSignedPercent, pnlTextClass } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import type { BacktestSummary } from '@domains/strategy/backtest/model/types'

interface Props {
  /** 없으면 실행 중 스켈레톤으로 그린다 */
  summary?: BacktestSummary
  /** VR 적립·인출 실행이면 서버가 수익률·낙폭을 적립·인출을 뺀 시간가중수익률(TWR)로 준다 */
  excludesRecurringFlows?: boolean
}

// 모바일 2열에서 큰 금액이 카드 밖으로 넘치지 않게 성과 탭(StatsKpiRow)과 같은 크기·줄바꿈 규칙을 쓴다
const CARD_CLASS = 'min-w-0'
// 카드 안 폭은 360px 화면에서 약 124px — "$1,234,567.89"(text-lg 약 140px)는 넘치므로 숫자 중간에서라도 줄을 바꾼다(AccountSummaryCard와 같은 규칙)
const VALUE_CLASS = cn(KPI_TILE_VALUE_CLASS, '[overflow-wrap:anywhere]')

// 백테스트 요약 카드 한 장 — 일반 요약과 DCA 요약(DcaBacktestSummaryCards)이 같은 크기·줄바꿈 규칙으로 그린다
export function backtestSummaryCard(label: string, value: string | undefined, valueClassName?: string, sub?: string, skeleton = false) {
  return (
    <KpiCard
      label={label}
      value={value}
      sub={sub}
      skeleton={skeleton}
      className={CARD_CLASS}
      valueClassName={cn(VALUE_CLASS, valueClassName)}
    />
  )
}

export function BacktestSummaryCards({ summary, excludesRecurringFlows }: Props) {
  const card = (label: string, value: string | undefined, valueClassName?: string, sub?: string) =>
    backtestSummaryCard(label, value, valueClassName, sub, !summary)
  const cagr = summary?.cagr
  const flowSub = summary && excludesRecurringFlows ? '적립·인출 제외' : undefined

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {card('최종 자산', summary && `$${fmtUsd(summary.finalAsset)}`)}
      {card('누적 수익률', summary && fmtSignedPercent(summary.totalReturnRate), summary && pnlTextClass(summary.totalReturnRate), flowSub)}
      {/* 서버가 365일 미만 구간은 연환산 왜곡을 피하려 null로 준다 */}
      {card('연평균 수익률', summary && fmtSignedPercent(cagr), cagr != null ? pnlTextClass(cagr) : undefined, summary && cagr == null ? '1년 미만 구간은 미표시' : flowSub)}
      {/* 낙폭은 항상 0 이하라 손익색을 칠하지 않는다 */}
      {card('최대 낙폭', summary && fmtSignedPercent(summary.mdd), undefined, flowSub)}
      {card('체결 건수', summary && `${summary.tradeCount}건`)}
      {/* 서버 cycleCount는 기간 끝에 진행 중인 마지막 사이클까지 센다 */}
      {card('사이클 수', summary && `${summary.cycleCount}회`, undefined, summary && '진행 중 사이클 포함')}
    </div>
  )
}
