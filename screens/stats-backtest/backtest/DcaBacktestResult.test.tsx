import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@testing/renderApp'
import type { BacktestDcaStats, BacktestSummary } from '@domains/strategy/backtest/model/types'
import { DcaBacktestSummaryCards } from './DcaBacktestSummaryCards'
import { DcaBacktestBreakdown } from './DcaBacktestBreakdown'

const SUMMARY: BacktestSummary = {
  finalAsset: 1150, totalInvested: 1000, totalReturnRate: 0.08, cagr: null, mdd: -0.12, tradeCount: 5, cycleCount: 1,
}
const DCA: BacktestDcaStats = {
  cashFlowMode: 'DEPOSIT_PER_ROUND', principalReturnRate: 0.15, totalDeposited: 1000, endingCash: 150, totalBuyAmount: 1000,
  totalBuyQuantity: 20, averageBuyPrice: 50, roundCount: 7, orderedCount: 5, filledCount: 4, unfilledCount: 1,
  skips: [{ reason: 'DATA_UNAVAILABLE', count: 2 }],
  rules: [{ ruleNumber: 1, orderedCount: 5, filledCount: 4, skippedCount: 2 }],
}

describe('DCA 백테스트 결과', () => {
  it('원금 대비 수익률과 입금 효과를 뺀 시간가중 수익률을 나란히 보인다', () => {
    renderApp(<DcaBacktestSummaryCards summary={SUMMARY} dca={DCA} />)

    expect(screen.getByText('원금 대비 수익률')).toBeInTheDocument()
    expect(screen.getByText('+15.0%')).toBeInTheDocument()
    expect(screen.getByText('시간가중 수익률')).toBeInTheDocument()
    expect(screen.getByText('+8.0%')).toBeInTheDocument()
    expect(screen.getByText('회차 입금 $1,000.00 · 현금 $150.00')).toBeInTheDocument()
    expect(screen.getByText('주문 5 · 체결 4 · 미체결 1')).toBeInTheDocument()
  })

  it('원금이 없으면 원금 대비 수익률을 비워 둔다', () => {
    renderApp(<DcaBacktestSummaryCards summary={SUMMARY} dca={{ ...DCA, principalReturnRate: null, cashFlowMode: 'SEED_ONLY' }} />)

    expect(screen.getByText('원금 없음')).toBeInTheDocument()
    expect(screen.queryByText(/회차 입금/)).not.toBeInTheDocument()
    expect(screen.getByText('현금 $150.00')).toBeInTheDocument()
  })

  it('건너뛴 사유는 meta 라벨로, 규칙별 결과는 요청 순번으로 보인다', () => {
    renderApp(<DcaBacktestBreakdown dca={DCA} />)

    expect(screen.getByText('데이터 확보 실패')).toBeInTheDocument()
    expect(screen.getByText('2회')).toBeInTheDocument()
    expect(screen.getByText('규칙 1')).toBeInTheDocument()
    expect(screen.getByText('주문 5 · 체결 4 · 건너뜀 2')).toBeInTheDocument()
  })

  it('실행 입력의 규칙이 있으면 규칙 목록과 같은 요약 문구를 순번 옆에 보인다', () => {
    renderApp(
      <DcaBacktestBreakdown
        dca={DCA}
        rules={[{
          direction: 'BUY', frequency: 'WEEKLY', dayOfWeek: 'MONDAY', dayOfMonth: null, orderType: 'MOC',
          sizing: { type: 'HOLDING_PERCENT', amount: null, percent: 10 }, shortfall: 'PARTIAL', conditions: [],
        }]}
      />,
    )

    expect(screen.getByText('규칙 1')).toBeInTheDocument()
    expect(screen.getByText('매수 · 매주 월요일 · MOC · 보유 10%')).toBeInTheDocument()
  })
})
