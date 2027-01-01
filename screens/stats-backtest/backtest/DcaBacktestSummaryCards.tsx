import { fmtUsd } from '@shared/lib/format/money'
import { fmtSignedPercent } from '@shared/lib/format/number'
import { pnlTextClass } from '@shared/lib/format/pnl'
import type { BacktestDcaStats, BacktestSummary } from '@domains/strategy/backtest/model/types'
import { backtestSummaryCard as card } from './BacktestSummaryCards'

interface Props {
  summary: BacktestSummary
  dca: BacktestDcaStats
}

// DCA 결과 요약 — 넣은 돈 대비 결과(원금 대비 수익률)와, 입금 효과를 뺀 운용 성과(시간가중 수익률·낙폭)를 나란히 둔다.
// 서버 summary의 수익률·MDD는 DCA에서 시간가중 지수 기준이다(decisions.md "DCA 백테스트" D2)
export function DcaBacktestSummaryCards({ summary, dca }: Props) {
  const principalRate = dca.principalReturnRate
  // 최종 자산 중 쓰지 않은 현금 — 조건이 안 맞아 사지 않은 회차의 입금과 매도 대금이 남는다
  const cash = `현금 $${fmtUsd(dca.endingCash)}`
  const assetHint = dca.cashFlowMode === 'DEPOSIT_PER_ROUND' ? `회차 입금 $${fmtUsd(dca.totalDeposited)} · ${cash}` : cash

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {card('최종 자산', `$${fmtUsd(summary.finalAsset)}`, undefined, assetHint)}
      {/* 원금(시드 + 시작일 종가로 평가한 보유 + 입금)이 0이면 서버가 null로 준다 */}
      {card('원금 대비 수익률', fmtSignedPercent(principalRate), principalRate != null ? pnlTextClass(principalRate) : undefined, principalRate == null ? '원금 없음' : '넣은 돈 대비')}
      {card('시간가중 수익률', fmtSignedPercent(summary.totalReturnRate), pnlTextClass(summary.totalReturnRate), '입금 효과 제외')}
      {/* 낙폭은 항상 0 이하라 손익색을 칠하지 않는다 */}
      {card('최대 낙폭', fmtSignedPercent(summary.mdd), undefined, '입금 효과 제외')}
      {card('평균 매입 단가', dca.averageBuyPrice != null ? `$${fmtUsd(dca.averageBuyPrice)}` : '-', undefined, `매수 ${dca.totalBuyQuantity}주`)}
      {card('판정 회차', `${dca.roundCount}회`, undefined, `주문 ${dca.orderedCount} · 체결 ${dca.filledCount} · 미체결 ${dca.unfilledCount}`)}
    </div>
  )
}
