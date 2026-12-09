'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { KpiCard } from '@shared/ui/kpi-card/KpiCard'
import { useManageStrategyMutations } from '@domains/strategy/manage-strategy/useManageStrategyMutations'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { dcaIndicatorLabel, formatDcaCondition, formatDcaSchedule, formatDcaSizing } from '@domains/strategy/model/dcaFormat'
import type { Strategy } from '@domains/strategy/model/types'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { Badge } from '@shared/ui/Badge'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import { fmtDate } from '@shared/lib/format'
import { StrategyTradesTab } from '@domains/strategy/cycle-history/StrategyTradesTab'
import { HoldingGrid, TILE } from './HoldingGrid'
import { StrategyInfoCard } from './StrategyMetaSection'
import { CloseStrategyDialog } from './CloseStrategyDialog'
import { StrategyToggleButton } from './StrategyToggleButton'
import { DcaExecutionHistory } from './DcaExecutionHistory'

interface Props {
  accountId: string
  broker: string
  strategy: Strategy
}

// 규칙 카드는 한 줄 배치라 메타 라벨(가용만큼 주문·주문하지 않음) 대신 짧게 — 모르는 코드는 메타 라벨로
const SHORTFALL_SHORT: Record<string, string> = { PARTIAL: '잔량', REJECT: '주문 안 함' }

function RuleField({ label, className, inline, children }: { label: string; className?: string; inline?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn(inline && 'flex items-baseline gap-2', className)}>
      <dt className={cn('text-xs text-muted-foreground', inline && 'shrink-0')}>{label}</dt>
      <dd className={cn(!inline && 'mt-0.5')}>{children}</dd>
    </div>
  )
}

// DCA 상세 — NextOrderCard(다음 주문)를 두지 않고 보유 현황·규칙 카드(다음 판정일)·회차 이력을 표시한다.
// 서버 미리보기는 DCA도 지원하지만 DCA는 다음 실행일만 보이기로 한 제품 결정(D10)이다.
// 구성은 주식 전략 상세(전략 정보 / 다음 주문 2단 → 이력 → 제어 카드)를 따르고, 다음 주문 자리에 규칙 카드를 둔다
// dca가 없어도(응답 누락) 보유 수량·이력·중지/삭제는 그대로 노출한다
export function DcaStrategyDetail({ accountId, broker, strategy }: Props) {
  const { push } = useRouter()
  const { labelOf } = useMeta()
  const [closeOpen, setCloseOpen] = useState(false)
  const { dca } = strategy
  const { pause, resume, remove, archive, isPausing, isResuming, isDeleting, isArchiving } = useManageStrategyMutations({
    onDeleted: () => push(`/accounts/${accountId}`),
    onArchived: () => push(`/accounts/${accountId}`),
  })
  const toggleLoading = isPausing || isResuming
  const loading = toggleLoading || isDeleting || isArchiving
  const toggleLabel = toggleLoading ? '처리 중…' : strategy.status === 'ACTIVE' ? '일시중지' : '재개'

  return (
    <div className="space-y-4">
      {/* PC: 전략 정보 / 규칙 2단 — 주식 전략 상세의 전략 정보 / 다음 주문 배치를 따른다 */}
      <div className="space-y-4 xl:grid xl:grid-cols-2 xl:gap-4 xl:space-y-0">
        <StrategyInfoCard strategy={strategy}>
          {/* xl 반쪽 카드에서는 주식 전략 상세처럼 2열로 두고 날짜만 전체 폭 */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-2">
            <KpiCard label="전략타입" value={labelOf('strategyTypes', strategy.type)} {...TILE} />
            <KpiCard label="예수금" value={<Amount value={strategy.ledgerDeposit} currency="USD" />} {...TILE} />
            <KpiCard label="시작일" value={strategy.startDate ? fmtDate(strategy.startDate) : '미설정'} className="col-span-2 lg:col-span-1 xl:col-span-2 p-4 lg:p-5" valueClassName={TILE.valueClassName} />
          </div>
          <HoldingGrid accountId={accountId} ticker={strategy.ticker} holdings={dca?.currentHoldings} avgPrice={dca?.avgPrice} gridClassName="xl:grid-cols-2" />
        </StrategyInfoCard>

        {dca && (
          <Surface size="compact" className="flex flex-col gap-4 overflow-hidden text-sm">
            <SectionTitle className="pb-3">규칙</SectionTitle>
            <div>
              <ul className="space-y-3">
                {dca.rules.map((r) => (
                  <li key={r.ruleKey} className="rounded-lg border border-border px-3 py-2.5">
                    {/* 모바일 세로 길이를 줄이려 주기·주문 방식은 배지 옆 한 줄, 다음 판정·최근 결과는 하단 보조 줄로 둔다 */}
                    <div className="flex flex-wrap items-center gap-x-2">
                      <Badge tone="none" size="sm" className={directionBadgeClass(r.direction)}>{labelOf('orderDirections', r.direction)}</Badge>
                      <span data-testid="rule-summary">
                        {[formatDcaSchedule(r, labelOf('dcaFrequencies', r.frequency)), labelOf('orderTypes', r.orderType)].join(' · ')}
                      </span>
                    </div>
                    <dl className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
                      <RuleField label="금액" inline>{formatDcaSizing(r.sizing)}</RuleField>
                      <RuleField label="조건" inline>
                        {r.conditions.length === 0 ? '조건 없이 매 회차 주문' : r.conditions.map((c, i) => (
                          <div key={i}>{formatDcaCondition(c, dcaIndicatorLabel(c.indicator, labelOf('dcaIndicators', c.indicator)), labelOf('dcaOperators', c.operator))}</div>
                        ))}
                      </RuleField>
                      <RuleField label={r.direction === 'SELL' ? '보유 부족 시' : '잔고 부족 시'} inline>
                        {SHORTFALL_SHORT[r.shortfall] ?? labelOf('dcaShortfallPolicies', r.shortfall)}
                      </RuleField>
                    </dl>
                    <p data-testid="rule-footer" className="mt-2.5 text-xs text-muted-foreground">
                      다음 판정{' '}
                      {/* 배치는 운영중 전략만 주문한다 — 일시중지 중에는 날짜를 보이지 않는다 */}
                      {strategy.status === 'PAUSED' ? '일시중지 중' : !r.nextExecution ? '미정' : fmtDate(r.nextExecution.kstTradeDate)}
                      {' · 최근 '}
                      {/* 건너뛴 회차는 사유만으로 충분하다 — "건너뜀 · 조건 미충족" 대신 "조건 미충족" */}
                      {!r.lastExecution ? '-' : r.lastExecution.skipReason ? labelOf('dcaSkipReasons', r.lastExecution.skipReason) : labelOf('dcaExecutionStatuses', r.lastExecution.status)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </Surface>
        )}
      </div>

      {/* PC 2단: 주식 전략 상세와 같은 배치 — 모바일은 실행 이력이 먼저, PC는 잔고 이력이 왼쪽 */}
      <div className="space-y-4 xl:grid xl:grid-cols-2 xl:items-start xl:gap-4 xl:space-y-0">
        <div className="xl:order-2">
          <DcaExecutionHistory strategyId={strategy.id} rules={dca?.rules ?? []} />
        </div>
        <div className="xl:order-1">
          <StrategyTradesTab strategyId={strategy.id} />
        </div>
      </div>

      <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
        <div className="p-5 grid grid-cols-2 items-start gap-x-3 gap-y-1">
          <StrategyToggleButton active={strategy.status === 'ACTIVE'} loading={loading} label={toggleLabel}
            onClick={() => (strategy.status === 'ACTIVE' ? pause(strategy) : resume(strategy))} />
          <CloseStrategyDialog
            open={closeOpen}
            onOpenChange={setCloseOpen}
            ticker={strategy.ticker}
            broker={broker}
            hasHoldings={!!dca?.currentHoldings}
            onArchive={() => archive(strategy)}
            onDelete={() => remove(strategy)}
            disabled={loading}
            isArchiving={isArchiving}
            isDeleting={isDeleting}
          />
        </div>
      </Surface>
    </div>
  )
}
