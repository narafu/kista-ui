'use client'

import { useState } from 'react'
import { $api } from '@shared/api/client'
import type { StrategyType } from '@shared/lib/api-schema'
import { useStatsCurrency } from '@domains/stats/hooks/useStatsCurrency'
import { CurrencyToggle } from '@shared/ui/CurrencyToggle'
import { cn } from '@shared/lib/utils'
import { EmptyState } from '@shared/ui/EmptyState'
import { CardSkeleton } from '@shared/ui/CardSkeleton'
import { normalizeEquityCurve } from './lib/normalizeEquityCurve'
import { SummarySection, CurveSection } from './StatsSections'
import { StrategyTypeComparison } from './StrategyTypeComparison'
import { CyclePerformanceList } from './CyclePerformanceList'

// 서버 range 프리셋 코드 그대로 토글 값으로 쓴다(날짜 계산은 서버가 한다).
export type RangeKey = 'LAST_30_DAYS' | 'LAST_3_MONTHS' | 'LAST_6_MONTHS' | 'LAST_1_YEAR' | 'ALL'

export function StatsOverview() {
  const [range, setRange] = useState<RangeKey>('LAST_3_MONTHS')
  const [strategyTypeFilter, setStrategyTypeFilter] = useState<string | undefined>(undefined)

  const { currency, options: currencyOptions, setCurrency } = useStatsCurrency()
  const summaryQuery = $api.useQuery('get', '/api/stats/summary', { params: { query: { currency } } })

  // 초기 상태(LAST_3_MONTHS)는 서버 prefetch key와 일치해야 hydration이 적중한다.
  const curveQuery = $api.useQuery(
    'get',
    '/api/stats/equity-curve',
    { params: { query: { range, type: strategyTypeFilter as StrategyType | undefined, currency } } },
    { placeholderData: (prev) => prev },
  )

  const currencyToggle = <CurrencyToggle options={currencyOptions} value={currency} onChange={setCurrency} />

  if (summaryQuery.isPending || curveQuery.isPending) {
    // 통화를 바꾸는 동안에도 선택 버튼은 남겨 둔다(이전 통화 값을 새 단위로 보여주지 않으려 placeholder는 쓰지 않는다)
    return (
      <div className="flex flex-col gap-4">
        {currencyToggle}
        <CardSkeleton className="h-24" />
        <CardSkeleton className="h-72" />
      </div>
    )
  }

  const summary = summaryQuery.data
  const curve = curveQuery.data
  const summaryFailed = summaryQuery.isError && !summary
  const curveFailed = curveQuery.isError && !curve

  const rows = curve ? normalizeEquityCurve(curve.points) : []
  const byType = summary?.byType ?? []

  const isEmpty = !summaryFailed && !curveFailed && byType.length === 0 && rows.length === 0

  return (
    <div className="flex flex-col gap-4">
      {currencyToggle}
      {isEmpty ? (
        <>
          <EmptyState
            message={'아직 집계된 통계가 없습니다.\n모의계좌는 집계에서 제외되며, 전략이 매매를 시작하면 통계가 쌓입니다.'}
            className="whitespace-pre-line"
          />
          {/* 요약·추이는 모의계좌를 빼고 집계하지만 사이클 목록은 포함하므로, 모의계좌 사이클만 있어도 목록은 보여준다 */}
          <CyclePerformanceList typeFilter={strategyTypeFilter} />
        </>
      ) : (
        <>
          <SummarySection failed={summaryFailed} summary={summary} currency={currency} />

          <CurveSection
            failed={curveFailed}
            rows={rows}
            stale={curveQuery.isPlaceholderData}
            range={range}
            onRangeChange={setRange}
            strategyTypes={byType}
            strategyTypeFilter={strategyTypeFilter}
            onStrategyTypeFilterChange={setStrategyTypeFilter}
          />

          {/* 넓은 PC(2xl): 사이클 성과 / 전략 유형 비교 2단. 두 표가 6열이라 xl 반쪽 폭에서는 잘려 2xl부터 나눈다. 비교가 없으면 사이클 성과가 전체 폭 */}
          <div className={cn('flex flex-col gap-4', !summaryFailed && '2xl:grid 2xl:grid-cols-2 2xl:items-start')}>
            <CyclePerformanceList typeFilter={strategyTypeFilter} />
            {summaryFailed ? null : <StrategyTypeComparison byType={byType} currency={currency} />}
          </div>
        </>
      )}
    </div>
  )
}
