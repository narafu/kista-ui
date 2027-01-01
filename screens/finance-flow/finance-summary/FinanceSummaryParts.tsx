'use client'

import type { ReactNode } from 'react'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { YearSelect } from '@shared/ui/YearSelect'
import { ratioToPercent } from '@shared/lib/format/number'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import { lastSelectableYear, type Period, type PeriodMode } from '@domains/finance/lib/period'
import { KpiCard, KPI_AMOUNT_VALUE_CLASS } from '@shared/ui/kpi-card/KpiCard'


const MODE_OPTIONS: { value: PeriodMode; label: string }[] = [
  { value: 'monthly', label: '월간' },
  { value: 'yearly', label: '연간' },
]


export function PeriodControls({ period, onPeriodChange, today }: {
  period: Period
  onPeriodChange: (period: Period) => void
  today: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {period.mode === 'monthly' ? (
        <YearMonthSelect
          value={period.month}
          onValueChange={(month) => onPeriodChange({ ...period, month })}
          today={today}
          maxYear={lastSelectableYear(today)}
        />
      ) : (
        <YearSelect
          value={Number(period.month.slice(0, 4))}
          onValueChange={(year) => onPeriodChange({ ...period, month: `${year}-${period.month.slice(5, 7)}` })}
          today={today}
          maxYear={lastSelectableYear(today)}
        />
      )}
      <SegmentedToggle
        aria-label="기간 모드"
        options={MODE_OPTIONS}
        value={period.mode}
        onChange={(mode) => onPeriodChange({ ...period, mode })}
        className="grid grid-cols-2"
        itemClassName="px-3 py-1 text-sm"
      />
    </div>
  )
}

// 증감은 색 없이 부호로만 보인다 — 빨강·파랑은 시세·손익 방향이라 수입·소비의 증감에 쓰면 뜻이 섞인다
function deltaLabel(label: string, delta: number) {
  return (
    <span className="text-muted-foreground tabular-nums">
      {label} <Amount value={delta} currency="KRW" signed />
    </span>
  )
}

function totalSub(
  mode: PeriodMode,
  previousDelta: number | null,
  previousYearDelta: number | null,
  previousYearLabel: string,
): ReactNode {
  if (mode === 'monthly' && previousDelta !== null) return deltaLabel('전월대비', previousDelta)
  if (mode === 'yearly' && previousYearDelta !== null) return deltaLabel(previousYearLabel, previousYearDelta)
  return undefined
}

export function FinanceKpis({ mode, total, count, previousDelta, previousYearDelta, previousYearLabel, incomeRatio, remainingAmount, yearlyAverage, yearlyAverageLabel }: {
  mode: PeriodMode
  total: number
  count: number
  previousDelta: number | null
  previousYearDelta: number | null
  previousYearLabel: string
  incomeRatio: number | null
  remainingAmount: number | null
  yearlyAverage: number | null
  yearlyAverageLabel: string
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <KpiCard
        label="합계"
        value={<Amount value={total} currency="KRW" />}
        sub={totalSub(mode, previousDelta, previousYearDelta, previousYearLabel)}
        valueClassName={KPI_AMOUNT_VALUE_CLASS}
      />
      {incomeRatio !== null && (
        <KpiCard label="수입 대비 비율" value={`${ratioToPercent(incomeRatio)}%`} valueClassName={KPI_AMOUNT_VALUE_CLASS} />
      )}
      {/* 남은 금액 카드는 수입 탭에서만 노출한다(올해 월평균 카드보다 앞) — 소비·저축 탭은 예산 대비
          카드가 이미 있어 중복 정보로 판단돼 제외됐다. */}
      {remainingAmount !== null && (
        <KpiCard
          label="남은 금액"
          value={<Amount value={remainingAmount} currency="KRW" signed />}
          // 남은 금액은 시세가 아니라 예산 상태라 상승(빨강)·하락(파랑)을 쓰지 않는다 — 모자랄 때만 위험색
          valueClassName={cn(KPI_AMOUNT_VALUE_CLASS, remainingAmount < 0 && 'text-destructive')}
        />
      )}
      {yearlyAverage !== null && (
        <KpiCard label={yearlyAverageLabel} value={<Amount value={yearlyAverage} currency="KRW" />} valueClassName={KPI_AMOUNT_VALUE_CLASS} />
      )}
      <KpiCard label="거래건수" value={`${count}건`} valueClassName={KPI_AMOUNT_VALUE_CLASS} />
    </div>
  )
}
