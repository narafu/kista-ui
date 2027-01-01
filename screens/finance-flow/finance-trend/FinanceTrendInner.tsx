'use client'

import { useMemo, useState } from 'react'
// 아래 FinanceTrend.tsx의 next/dynamic({ ssr: false }) 셸이 이 파일 자체를 지연 로드한다.
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { krwYAxis } from '@shared/ui/chart/krwYAxis'
import { Line, ReferenceArea } from 'recharts'
import { TOOLTIP_CONTENT_STYLE } from '@shared/ui/chart/styles'
import { Skeleton } from '@/components/ui/skeleton'
import { SectionError } from '@shared/ui/SectionError'
import { fmtShortYearMonth, todayKst } from '@shared/lib/format/date'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'
import { Amount } from '@shared/ui/Amount'
import { flowCategoryColor } from '@domains/finance/lib/colors'
import { orderedFlowRootIds } from '@domains/finance/lib/categoryTree'
import { useFlowTrendQuery } from '@domains/finance/hooks/useFinanceQueries'
import { DELETED_CATEGORY_LABEL, type CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FinanceCategory, FinanceCategoryType } from '@domains/finance/model/types'
import type { Period, TrendRange } from '@domains/finance/lib/period'

const SERIES_OPTIONS: { value: 'total' | 'category'; label: string }[] = [
  { value: 'total', label: '합계' },
  { value: 'category', label: '카테고리별' },
]

// 아직 값이 다 쌓이지 않은 구간(이번 달·올해부터 마지막 점까지)의 점 — 내년까지 고를 수 있어 여러 개일 수 있다.
// 다 과거면 빈 배열이다.
export function inProgressPoints<T extends { period: string }>(points: T[], today: string): T[] {
  return points.filter((point) => isInProgress(point.period, today))
}

// period는 'YYYY' 또는 'YYYY-MM'이다. 오늘을 점의 길이에 맞춰 잘라 비교한다 — 화면의 월간·연간 모드로 정하면 모드를 바꾸고
// 새 응답이 오기 전(이전 응답을 그대로 그리는 동안) 형식이 어긋나 지난 달까지 진행 중으로 보인다.
function isInProgress(period: string, today: string): boolean {
  return period >= today.slice(0, period.length)
}

interface Props {
  type: FinanceCategoryType
  range: TrendRange
  categoryTree: FinanceCategory[]
  index: CategoryIndex
  period: Period
  isLoading: boolean
}

export default function FinanceTrendInner({ type, range, categoryTree, index, period, isLoading }: Props) {
  const [byCategory, setByCategory] = useState(false)
  const { masked } = useAmountHiddenPreference()

  // 월간은 월별, 연간은 연도별 버킷(range 'all'이면 가장 오래된 거래부터). byCategory는 루트별 합 배열이라
  // 라인 dataKey가 바로 찾도록 rootId → 합계 맵으로 바꿔 둔다.
  const trendQuery = useFlowTrendQuery(type, period, range, { enabled: !isLoading })
  const trend = useMemo(
    () => (trendQuery.data?.points ?? []).map((point) => ({
      period: point.period,
      amount: point.amount,
      byCategory: Object.fromEntries(point.byCategory.map((entry) => [entry.categoryId, entry.amount])) as Record<string, number>,
    })),
    [trendQuery.data],
  )
  // 트리 루트 뒤에 트리에 없는 루트(삭제된 카테고리)까지 — 이름은 DELETED_CATEGORY_LABEL
  const orderedRootIds = useMemo(() => orderedFlowRootIds(categoryTree, trendQuery.data?.points ?? []), [categoryTree, trendQuery.data])

  if (isLoading || trendQuery.isLoading) {
    return <Skeleton className="min-h-[240px] sm:min-h-[280px]" />
  }
  if (!trendQuery.data) {
    return <SectionError frame="inset" message="추이를 불러오지 못했습니다." error={trendQuery.error} />
  }

  const hasData = trend.some((point) => point.amount !== 0)
  const stale = trendQuery.isPlaceholderData
  const today = todayKst()
  // 이번 달·올해부터는 아직 덜 쌓인 값이라 급락처럼 보인다 — 그 구간을 앞 점부터 음영으로 따로 표시한다.
  // 앞 점이 없으면(전부 진행 중) 비교할 과거가 없어 표시하지 않는다.
  const pending = inProgressPoints(trend, today)
  const firstPending = pending[0]
  const lastPoint = trend.at(-1)
  const prevPoint = trend.at(-pending.length - 1)
  const inProgress = firstPending != null && lastPoint != null && prevPoint != null
  // 화면에 그리는 선의 값만 — 합계 선은 늘 그린다
  const plottedValues = trend.flatMap((point) => [
    point.amount,
    ...(byCategory ? orderedRootIds.map((rootId) => point.byCategory[rootId] ?? 0) : []),
  ])
  const periodLabel = (value: string) => (isInProgress(value, today) ? `${fmtShortYearMonth(value)} (진행 중)` : fmtShortYearMonth(value))

  return (
    <div className="flex flex-1 flex-col gap-3">
      {!hasData ? (
        <div aria-busy={stale} className="flex flex-1 items-center justify-center">
          <p className="text-sm text-muted-foreground">표시할 추이 데이터가 없습니다.</p>
        </div>
      ) : (
        <>
          <div className="flex justify-end">
            <SegmentedToggle
              aria-label="추이 표시 방식"
              options={SERIES_OPTIONS}
              value={byCategory ? 'category' : 'total'}
              onChange={(value) => setByCategory(value === 'category')}
            />
          </div>
          <div aria-busy={stale} className="flex flex-1 flex-col">
            {/* hover 가독성 — AssetTrendInner와 동일한 가이드선·강조 점·툴팁 스타일. 카테고리별 보기의
                계열 구분은 globals.css의 툴팁 항목 색 점이 맡는다. */}
            <ChartFrame
              data={trend}
              x="period"
              title={period.mode === 'yearly' ? '연도별 추이' : '월별 추이'}
              height="md"
              xFormat={fmtShortYearMonth}
              yAxis={krwYAxis(plottedValues, masked)}
              legend={byCategory}
              tooltip={{
                formatter: (value, name) => [<Amount key="amount" value={Number(value)} currency="KRW" revealable={false} />, name],
                labelFormatter: (label) => periodLabel(String(label)),
                cursor: { stroke: 'var(--muted-foreground)', strokeWidth: 1, strokeDasharray: '4 4' },
                contentStyle: {
                  ...TOOLTIP_CONTENT_STYLE,
                  fontSize: 14,
                  borderRadius: 8,
                  padding: '8px 12px',
                  boxShadow: '0 4px 12px rgb(0 0 0 / 0.12)',
                },
                labelStyle: { fontSize: 12, color: 'var(--muted-foreground)', marginBottom: 2 },
                itemStyle: { fontWeight: 600 },
              }}
            >
              {inProgress && (
                <ReferenceArea
                  x1={prevPoint.period}
                  x2={lastPoint.period}
                  fill="var(--muted)"
                  fillOpacity={0.6}
                  strokeOpacity={0}
                  label={{ value: '진행 중', position: 'insideTopRight', fontSize: 12, fill: 'var(--muted-foreground)' }}
                />
              )}
              <Line
                type="monotone"
                dataKey="amount"
                name="합계"
                stroke="var(--chart-1)"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 6, stroke: 'var(--card)', strokeWidth: 2, fill: 'var(--chart-1)' }}
                animationDuration={500}
                animationEasing="ease-out"
              />
              {byCategory && orderedRootIds.map((rootId) => (
                <Line
                  key={rootId}
                  type="monotone"
                  dataKey={(point: (typeof trend)[number]) => point.byCategory[rootId] ?? 0}
                  name={index.get(rootId)?.name ?? DELETED_CATEGORY_LABEL}
                  stroke={flowCategoryColor(orderedRootIds, rootId)}
                  strokeWidth={1.5}
                  dot={false}
                  activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2, fill: flowCategoryColor(orderedRootIds, rootId) }}
                  animationDuration={500}
                  animationEasing="ease-out"
                />
              ))}
            </ChartFrame>
          </div>
          {inProgress && (
            <p className="text-xs text-muted-foreground">
              {fmtShortYearMonth(firstPending.period)}{pending.length > 1 ? '부터는' : '은'} 아직 진행 중이라 값이 다 쌓이지 않았습니다.
            </p>
          )}
        </>
      )}
    </div>
  )
}
