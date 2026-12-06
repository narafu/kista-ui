'use client'

import { useMemo, useState } from 'react'
// 아래 FinanceTrend.tsx의 next/dynamic({ ssr: false }) 셸이 이 파일 자체를 지연 로드한다.
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { TOOLTIP_CONTENT_STYLE } from '@shared/ui/chart/styles'
import { Skeleton } from '@/components/ui/skeleton'
import { SectionError } from '@shared/ui/SectionError'
import { fmtKrwAxisTick, fmtShortYearMonth } from '@shared/lib/format'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { Amount } from '@shared/ui/Amount'
import { flowCategoryColor } from '@domains/finance/lib/colors'
import { sortCategoryTree } from '@domains/finance/lib/categoryTree'
import { useFlowTrendQuery } from '@domains/finance/hooks/useFinanceQueries'
import type { CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FinanceCategory, FinanceCategoryType } from '@domains/finance/model/types'
import type { Period, TrendRange } from '@domains/finance/lib/period'

const SERIES_OPTIONS: { value: 'total' | 'category'; label: string }[] = [
  { value: 'total', label: '합계' },
  { value: 'category', label: '카테고리별' },
]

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
  const orderedRootIds = useMemo(() => sortCategoryTree(categoryTree).map((c) => c.id), [categoryTree])

  if (isLoading || trendQuery.isLoading) {
    return <Skeleton className="min-h-[240px] sm:min-h-[280px]" />
  }
  if (!trendQuery.data) {
    return <SectionError message="추이를 불러오지 못했습니다." />
  }

  const hasData = trend.some((point) => point.amount !== 0)
  const stale = trendQuery.isPlaceholderData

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
              height="fill"
              xFormat={fmtShortYearMonth}
              yFormat={fmtKrwAxisTick}
              legend={byCategory}
              tooltip={{
                formatter: (value, name) => [<Amount key="amount" value={Number(value)} currency="KRW" revealable={false} />, name],
                labelFormatter: (label) => fmtShortYearMonth(String(label)),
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
                  name={index.get(rootId)?.name ?? rootId}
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
        </>
      )}
    </div>
  )
}
