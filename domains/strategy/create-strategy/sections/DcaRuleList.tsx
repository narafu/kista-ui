'use client'

import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { dcaIndicatorLabel, formatDcaCondition } from '@domains/strategy/model/dcaFormat'
import { DcaRuleSummaryLabel } from '@domains/strategy/ui/DcaRuleSummaryLabel'
import { type DcaDirection } from '@domains/strategy/model/types'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { StrategyFieldLabel } from '../StrategyFieldLabel'
import { LAST_DAY, MAX_DCA_RULES, type DcaRuleFormValues } from '../model/dcaRuleSchema'

interface Props {
  rules: DcaRuleFormValues[]
  onSelect: (index: number) => void
  onAdd: (direction: DcaDirection) => void
  registerRowRef: (index: number, el: HTMLButtonElement | null) => void
  error?: string
}

const SUMMARY_SEPARATOR = ' · '

// 폼 값(dayOfMonth 문자열, sizing 평탄화)을 공용 요약 포맷터 입력으로 바꾼다
function toSummaryInput(r: DcaRuleFormValues) {
  return {
    ...r,
    dayOfMonth: r.dayOfMonth && r.dayOfMonth !== LAST_DAY ? Number(r.dayOfMonth) : null,
    sizing: { type: r.sizingType, amount: r.amount, percent: r.percent },
  }
}

export function DcaRuleList({ rules, onSelect, onAdd, registerRowRef, error }: Props) {
  const { labelOf } = useMeta()

  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel>규칙 ({rules.length}/{MAX_DCA_RULES})</StrategyFieldLabel>
      {(rules.length === 0 || error) && (
        // 오류는 막힌 제출이 포커스를 옮기는 대상(data-submit-reason)
        <p {...(error ? { role: 'alert', tabIndex: -1, 'data-submit-reason': true } : {})}
          className={cn('py-2 text-sm', error ? 'text-status-error' : 'text-muted-foreground')}>{error ?? '규칙을 추가하세요.'}</p>
      )}
      <ul className="space-y-2">
        {rules.map((r, i) => {
          const conditions = r.conditions.length === 0
            ? '조건 없이 매 회차 주문'
            : r.conditions.map((c) => formatDcaCondition(
              { indicator: c.indicator, operator: c.operator, threshold: c.threshold ?? undefined, smaPeriod: c.smaPeriod ?? undefined },
              dcaIndicatorLabel(c.indicator, labelOf('dcaIndicators', c.indicator)),
              labelOf('dcaOperators', c.operator),
            )).join(' AND ')
          return (
            // 인덱스 키 — 행에 내부 상태가 없고 포커스 복귀도 인덱스로 찾는다
            <li key={i}>
              <button type="button" ref={(el) => registerRowRef(i, el)} onClick={() => onSelect(i)}
                className="flex w-full items-center gap-3 rounded-sm border border-border bg-card px-3 py-2.5 text-left hover:border-selection-hover-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    <DcaRuleSummaryLabel rule={toSummaryInput(r)} labelOf={labelOf} badgeClassName={directionBadgeClass(r.direction)} />
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {/* 접근성 이름에서 1행과 2행이 붙지 않게 하는 공백 */}
                    {' '}{conditions}{SUMMARY_SEPARATOR}{labelOf('dcaShortfallPolicies', r.shortfall)}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          )
        })}
      </ul>
      {rules.length < MAX_DCA_RULES && (
        <div className="mt-3 flex gap-2">
          <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" data-add-direction="BUY" onClick={() => onAdd('BUY')}><Plus className="size-3.5" />매수 규칙 추가</Button>
          <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" data-add-direction="SELL" onClick={() => onAdd('SELL')}><Plus className="size-3.5" />매도 규칙 추가</Button>
        </div>
      )}
    </div>
  )
}
