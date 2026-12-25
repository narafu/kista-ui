'use client'

import { $api } from '@shared/api/client'
import type { StrategyType } from '@shared/lib/api-schema'
import { useStatsCurrency } from '@domains/stats/hooks/useStatsCurrency'
import { CurrencyToggle } from '@shared/ui/CurrencyToggle'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { cn } from '@shared/lib/utils'
import { EmptyState } from '@shared/ui/EmptyState'
import { CardSkeleton } from '@shared/ui/CardSkeleton'
import { SectionError } from '@shared/ui/SectionError'
import { normalizeEquityCurve } from './lib/normalizeEquityCurve'
import { StatsKpiRow } from './StatsKpiRow'
import { DEFAULT_EQUITY_CURVE_RANGE, EquityCurveChart, parseEquityCurveRange } from './EquityCurveChart'
import { StrategyTypeComparison } from './StrategyTypeComparison'
import { CyclePerformanceList } from './CyclePerformanceList'

export function StatsOverview() {
  const [range, setRange] = useUrlState('range', parseEquityCurveRange)
  const [typeParam, setTypeParam] = useUrlState('type')

  const { currency, options: currencyOptions, setCurrency } = useStatsCurrency()
  const summaryQuery = $api.useQuery('get', '/api/stats/summary', { params: { query: { currency } } })
  // 사이클 성과 목록의 종목 선택지와 같은 조회(캐시 공유) — 타입 선택지를 모의계좌·보관 전략까지 넓히는 데 쓴다
  const strategiesQuery = $api.useQuery('get', '/api/trading-cycles', { params: { query: { includeArchived: true } } })

  // 타입 선택지 — 요약 집계 타입(모의계좌 제외)에 사이클 성과 목록이 보여 주는 전략 타입(모의계좌·보관 포함)을 더한다
  const byType = summaryQuery.data?.byType ?? []
  const strategyTypes = [...new Set([...byType.map(({ type }) => type), ...(strategiesQuery.data?.items ?? []).map(({ type }) => type)])]
  // 주소의 타입이 선택지에 없으면 전체로 읽는다 — 선택지를 다 받기 전에는 판단을 보류하고, 받지 못하면 고를 수 없으므로 전체다
  const typeKnown = summaryQuery.isPending || strategiesQuery.isPending || strategyTypes.some((type) => type === typeParam)
  const strategyTypeFilter = typeParam && typeKnown ? typeParam : undefined

  // 초기 상태(LAST_3_MONTHS)는 서버 prefetch key와 일치해야 hydration이 적중한다.
  const curveQuery = $api.useQuery(
    'get',
    '/api/stats/equity-curve',
    { params: { query: { range, type: strategyTypeFilter as StrategyType | undefined, currency } } },
    { placeholderData: (prev) => prev },
  )

  // 통화를 바꾸는 동안 요약·추이만 스켈레톤으로 둔다(이전 통화 값을 새 단위로 보여주지 않으려 placeholder는 쓰지 않는다).
  // 사이클 성과 목록은 같은 자리에 계속 그려 상태·계좌·종목 선택이 초기화되지 않게 한다
  const loading = summaryQuery.isPending || curveQuery.isPending
  const summary = summaryQuery.data
  const curve = curveQuery.data
  const summaryFailed = summaryQuery.isError && !summary
  const curveFailed = curveQuery.isError && !curve

  const rows = curve ? normalizeEquityCurve(curve.points) : []

  const isEmpty = !loading && !summaryFailed && !curveFailed && byType.length === 0 && rows.length === 0
  const showComparison = !loading && !isEmpty && !summaryFailed
  // 빈 상태에선 타입 토글이 사라지므로 목록에도 타입 필터를 걸지 않는다(모의계좌 전용 타입을 고른 채 통화를 바꿔도 목록이 걸러진 채 남지 않게). 고른 값은 두었다가 통계가 다시 보이면 쓴다
  const listTypeFilter = isEmpty ? undefined : strategyTypeFilter

  return (
    <div className="flex flex-col gap-4">
      <CurrencyToggle options={currencyOptions} value={currency} onChange={setCurrency} />
      {loading ? (
        <>
          <CardSkeleton className="h-24" />
          <CardSkeleton className="h-72" />
        </>
      ) : isEmpty ? (
        <EmptyState
          message={'아직 집계된 통계가 없습니다.\n모의계좌는 집계에서 제외되며, 전략이 매매를 시작하면 통계가 쌓입니다.'}
          className="whitespace-pre-line"
        />
      ) : (
        <>
          {summaryFailed ? <SectionError error={summaryQuery.error} /> : summary && <StatsKpiRow summary={summary} currency={currency} />}
          <EquityCurveChart
            failed={curveFailed}
            error={curveQuery.error}
            rows={rows}
            stale={curveQuery.isPlaceholderData}
            range={range}
            onRangeChange={(next) => setRange(next === DEFAULT_EQUITY_CURVE_RANGE ? null : next)}
            strategyTypes={strategyTypes}
            strategyTypeFilter={strategyTypeFilter}
            onStrategyTypeFilterChange={(type) => setTypeParam(type ?? null)}
          />
        </>
      )}

      {/* 넓은 PC(2xl): 사이클 성과 / 전략 유형 비교 2단. 두 표가 6열이라 xl 반쪽 폭에서는 잘려 2xl부터 나눈다. 비교가 없으면 사이클 성과가 전체 폭.
          요약·추이는 모의계좌를 빼고 집계하지만 사이클 목록은 포함하므로, 통계가 비어 있어도 목록은 보여준다 */}
      <div className={cn('flex flex-col gap-4', showComparison && '2xl:grid 2xl:grid-cols-2 2xl:items-start')}>
        <CyclePerformanceList typeFilter={listTypeFilter} />
        {showComparison && <StrategyTypeComparison byType={byType} currency={currency} />}
      </div>
    </div>
  )
}
