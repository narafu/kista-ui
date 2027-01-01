'use client'

import type { ReactNode } from 'react'

import { useMeta } from '@domains/meta/providers/MetaProvider'
import { dcaIndicatorLabel, formatDcaCondition, formatDcaRuleWhen, formatDcaSizing } from '@domains/strategy/model/dcaFormat'
import type { DcaRule } from '@domains/strategy/model/types'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { fmtDate } from '@shared/lib/format/date'
import { Badge } from '@shared/ui/Badge'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'

// 규칙 한 줄에 들어가게 메타 라벨(가용만큼 주문·주문하지 않음) 대신 짧게 — 모르는 코드는 메타 라벨로
const SHORTFALL_SHORT: Record<string, string> = { PARTIAL: '잔량', REJECT: '주문 안 함' }

/** DCA의 매매 규칙 — 다음 주문 카드 자리를 대신한다 */
export function DcaRulesCard({ rules, paused }: { rules: DcaRule[]; paused: boolean }) {
  return (
    <Surface size="flush" className="overflow-hidden text-sm">
      <div className="p-4">
        <SectionTitle>규칙</SectionTitle>
        <p className="mt-0.5 text-muted-foreground">규칙마다 정한 날에 조건을 확인하고 주문합니다. 요일·날짜는 미국 거래일, 다음 판정은 하루 뒤인 한국 거래일로 표시합니다.</p>
      </div>
      <ul>
        {rules.map((rule) => <RuleRow key={rule.ruleKey} rule={rule} paused={paused} />)}
      </ul>
    </Surface>
  )
}

function RuleRow({ rule, paused }: { rule: DcaRule; paused: boolean }) {
  const { labelOf } = useMeta()
  const { lastExecution: last } = rule
  // 배치는 운영중 전략만 주문한다 — 일시중지 중에는 날짜를 보이지 않는다
  const next = paused ? '일시중지 중' : rule.nextExecution ? fmtDate(rule.nextExecution.kstTradeDate) : '미정'
  // 건너뛴 회차는 사유만으로 충분하다 — "건너뜀 · 조건 미충족" 대신 "조건 미충족"
  const recent = !last ? '-' : last.skipReason ? labelOf('dcaSkipReasons', last.skipReason) : labelOf('dcaExecutionStatuses', last.status)
  return (
    <li className="space-y-1.5 border-t border-border px-4 py-3">
      <div className="flex items-center gap-2">
        <Badge tone="none" size="sm" className={directionBadgeClass(rule.direction)}>{labelOf('orderDirections', rule.direction)}</Badge>
        <span data-testid="rule-summary" className="min-w-0 font-semibold">{formatDcaRuleWhen(rule, labelOf)}</span>
        <span className="ml-auto whitespace-nowrap font-semibold tabular-nums"><span className="sr-only">금액 </span>{formatDcaSizing(rule.sizing)}</span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-muted-foreground">
        <dl className="contents">
          <RuleField label="조건">
            {rule.conditions.length === 0 ? '조건 없이 매 회차 주문' : rule.conditions.map((c, i) => (
              <div key={i}>{formatDcaCondition(c, dcaIndicatorLabel(c.indicator, labelOf('dcaIndicators', c.indicator)), labelOf('dcaOperators', c.operator))}</div>
            ))}
          </RuleField>
          <RuleField label={rule.direction === 'SELL' ? '보유 부족 시' : '잔고 부족 시'}>
            {SHORTFALL_SHORT[rule.shortfall] ?? labelOf('dcaShortfallPolicies', rule.shortfall)}
          </RuleField>
        </dl>
        <p data-testid="rule-footer">다음 판정 {next} · 최근 {recent}</p>
      </div>
    </li>
  )
}

function RuleField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="shrink-0">{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  )
}
