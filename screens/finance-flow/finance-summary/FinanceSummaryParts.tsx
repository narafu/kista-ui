'use client'

import type { ReactNode } from 'react'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { YearMonthSelect } from '@shared/ui/YearMonthSelect'
import { YearSelect } from '@shared/ui/YearSelect'
import { pnlTextClass, ratioToPercent } from '@shared/lib/format'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import type { FinanceCategoryType } from '@domains/finance/model/types'
import type { Period, PeriodMode } from '@domains/finance/lib/period'
import { KpiCard } from '@shared/ui/kpi-card/KpiCard'


const MODE_OPTIONS: { value: PeriodMode; label: string }[] = [
  { value: 'monthly', label: '월간' },
  { value: 'yearly', label: '연간' },
]

// 모바일 2열 격자에서도 숫자가 라벨(text-sm)보다 크게 읽히도록 text-xl부터 시작한다
const KPI_VALUE_CLASS = 'break-words text-xl sm:text-2xl lg:text-3xl'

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
        />
      ) : (
        <YearSelect
          value={Number(period.month.slice(0, 4))}
          onValueChange={(year) => onPeriodChange({ ...period, month: `${year}-${period.month.slice(5, 7)}` })}
          today={today}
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

// 소비는 늘어난 게 나쁜 신호라 색상 부호를 뒤집는다(AssetOverview의 부채 델타 반전과 동일 이유).
function deltaLabel(label: string, delta: number, type: FinanceCategoryType) {
  return (
    <span className={cn('tabular-nums', pnlTextClass(type === 'EXPENSE' ? -delta : delta))}>
      {label} <Amount value={delta} currency="KRW" signed />
    </span>
  )
}

function totalSub(
  mode: PeriodMode,
  previousDelta: number | null,
  previousYearDelta: number | null,
  type: FinanceCategoryType,
): ReactNode {
  if (mode === 'monthly' && previousDelta !== null) return deltaLabel('전월대비', previousDelta, type)
  if (mode === 'yearly' && previousYearDelta !== null) return deltaLabel('전년대비', previousYearDelta, type)
  return undefined
}

export function FinanceKpis({ type, mode, total, count, previousDelta, previousYearDelta, incomeRatio, remainingAmount, yearlyAverage, yearlyAverageLabel }: {
  type: FinanceCategoryType
  mode: PeriodMode
  total: number
  count: number
  previousDelta: number | null
  previousYearDelta: number | null
  incomeRatio: number | null
  remainingAmount: number | null
  yearlyAverage: number
  yearlyAverageLabel: string
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <KpiCard
        label="합계"
        value={<Amount value={total} currency="KRW" />}
        sub={totalSub(mode, previousDelta, previousYearDelta, type)}
        valueClassName={KPI_VALUE_CLASS}
      />
      {incomeRatio !== null && (
        <KpiCard label="수입 대비 비율" value={`${ratioToPercent(incomeRatio)}%`} valueClassName={KPI_VALUE_CLASS} />
      )}
      {/* 남은 금액 카드는 수입 탭에서만 노출한다(올해 월평균 카드보다 앞) — 소비·저축 탭은 예산 대비
          카드가 이미 있어 중복 정보로 판단돼 제외됐다. */}
      {remainingAmount !== null && (
        <KpiCard
          label="남은 금액"
          value={<Amount value={remainingAmount} currency="KRW" signed />}
          // 남은 금액은 시세가 아니라 예산 상태라 상승(빨강)·하락(파랑)을 쓰지 않는다 — 모자랄 때만 위험색
          valueClassName={cn(KPI_VALUE_CLASS, remainingAmount < 0 && 'text-destructive')}
        />
      )}
      <KpiCard label={yearlyAverageLabel} value={<Amount value={yearlyAverage} currency="KRW" />} valueClassName={KPI_VALUE_CLASS} />
      <KpiCard label="거래건수" value={`${count}건`} valueClassName={KPI_VALUE_CLASS} />
    </div>
  )
}
