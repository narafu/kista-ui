'use client'

import { StrategyTradesTab } from '@domains/strategy/cycle-history/StrategyTradesTab'
import { earliestNextExecution } from '@domains/strategy/model/dcaFormat'
import type { Strategy } from '@domains/strategy/model/types'
import { fmtDate } from '@shared/lib/format'
import { Amount } from '@shared/ui/Amount'
import { DcaExecutionHistory } from './DcaExecutionHistory'
import { DcaRulesCard } from './DcaRulesCard'
import { StrategyLifecycleSection } from './StrategyLifecycleSection'
import { SummaryCard, SummaryCell } from './SummaryCard'
import { useStrategyLifecycle } from './useStrategyLifecycle'

interface Props {
  accountId: string
  broker: string
  strategy: Strategy
}

// DCA 상세 — 다음 주문 카드를 두지 않고 규칙 카드(다음 판정일)와 회차 이력을 보인다.
// 서버 미리보기는 DCA도 지원하지만 DCA는 다음 실행일만 보이기로 한 제품 결정(D10)이다.
// dca가 없어도(응답 누락) 보유 수량·이력·중지/삭제는 그대로 노출한다
export function DcaStrategyDetail({ accountId, broker, strategy }: Props) {
  const { dca } = strategy
  const paused = strategy.status === 'PAUSED'
  const next = dca && earliestNextExecution(dca.rules)?.nextExecution
  const { toggle, close, leftoverOrders } = useStrategyLifecycle({ accountId, broker, strategy, hasHoldings: !!dca?.currentHoldings })

  return (
    <div className="space-y-4">
      <SummaryCard strategy={strategy} holdings={dca?.currentHoldings} avgPrice={dca?.avgPrice}>
        <SummaryCell label="예수금" value={<Amount value={strategy.ledgerDeposit} currency="USD" />} />
        <SummaryCell
          label="다음 판정일"
          value={paused ? '일시중지 중' : next ? fmtDate(next.kstTradeDate) : '미정'}
          sub={`시작일 ${strategy.startDate ? fmtDate(strategy.startDate) : '미설정'}`}
        />
      </SummaryCard>

      {dca && <DcaRulesCard rules={dca.rules} paused={paused} />}

      {/* PC 2단: 다른 전략 상세와 같은 배치 — 모바일은 실행 이력이 먼저, PC는 잔고 이력이 왼쪽 */}
      <div className="space-y-4 xl:grid xl:grid-cols-2 xl:items-start xl:gap-4 xl:space-y-0">
        <div className="xl:order-2">
          <DcaExecutionHistory strategyId={strategy.id} rules={dca?.rules ?? []} />
        </div>
        <div className="xl:order-1">
          <StrategyTradesTab strategyId={strategy.id} />
        </div>
      </div>

      <StrategyLifecycleSection toggle={toggle} close={close} broker={broker} leftoverOrders={leftoverOrders} />
    </div>
  )
}
