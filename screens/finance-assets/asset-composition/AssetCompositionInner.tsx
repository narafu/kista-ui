'use client'

// 아래 AssetComposition.tsx의 next/dynamic({ ssr: false }) 셸이 이 파일 자체를 지연 로드한다.
import { Bar } from 'recharts'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { ASSET_CLASS_ORDER, ASSET_L1_CATEGORY_IDS, orderedAssetCategoryIds } from '@domains/finance/lib/aggregate'
import { assetCategoryColor, assetClassColor } from '@domains/finance/lib/colors'
import { useAssetCategoryLabel, useAssetCompositionQuery } from '@domains/finance/hooks/useFinanceQueries'
import { type AssetClass, type AssetCompositionColumn } from '@domains/finance/model/types'
import { type TrendRange } from '@domains/finance/lib/period'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtDecimal } from '@shared/lib/format/number'
import { fmtShortYearMonth } from '@shared/lib/format/date'
import { Amount } from '@shared/ui/Amount'
import { SectionError } from '@shared/ui/SectionError'
import { SM_PX } from '@shared/lib/breakpoints'
import { CardTitle } from '@shared/ui/CardTitle'

function amountKey(item: string): string {
  return `${item}__amount`
}

function amountFromPayload(payload: unknown, item: string): number | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const value = (payload as Record<string, unknown>)[amountKey(item)]
  return typeof value === 'number' ? value : undefined
}

function toChartRows(columns: AssetCompositionColumn[]): Record<string, string | number>[] {
  return columns.map((column) => {
    const row: Record<string, string | number> = { month: column.month }
    for (const entry of column.entries) {
      row[entry.item] = entry.percent
      row[amountKey(entry.item)] = entry.amount
    }
    return row
  })
}

// 실제로 금액이 잡힌 자산군만 세그먼트로 노출한다. AssetClass는 서버 enum(닫힌 6값)이라
// ASSET_CLASS_ORDER 고정 순서에서 등장한 것만 걸러내면 된다 — 자유 입력이던 시절의
// "미등록 값 뒤에 이어붙이기" 방어는 더 이상 필요 없다.
function collectPresentSegments(columns: AssetCompositionColumn[]): string[] {
  const present = new Set<string>()
  for (const column of columns) {
    for (const entry of column.entries) {
      if (entry.amount > 0) present.add(entry.item)
    }
  }
  return ASSET_CLASS_ORDER.filter((item) => present.has(item))
}

// 카테고리 세그먼트 — 응답의 루트 순서(고정 L1 4개 뒤에 사용자 루트·삭제된 루트, 서버가 정렬)를 그대로 쓴다.
// 고정 목록으로만 그리면 그 밖의 루트가 빠져 막대가 100%에 못 미친다. 고정 L1은 0원이어도 늘 보이고(예전과 같다),
// 그 밖의 루트는 금액이 잡힌 달이 있을 때만 범례에 올린다(기록 없는 사용자 루트가 0% 범례로 늘어나지 않게).
// 색 순서(orderedIds)는 걸러내기 전 전체 순서다 — 자산 현황 카드의 카테고리 색과 맞춘다.
function collectCategorySegments(columns: AssetCompositionColumn[]): { segments: string[]; orderedIds: string[] } {
  const orderedIds = orderedAssetCategoryIds(columns.map((column) => column.entries.map((entry) => ({ categoryId: entry.item }))))
  const present = new Set(columns.flatMap((column) => column.entries.filter((entry) => entry.amount !== 0).map((entry) => entry.item)))
  return { segments: orderedIds.filter((id) => ASSET_L1_CATEGORY_IDS.includes(id) || present.has(id)), orderedIds }
}

interface CompositionChartProps {
  title: string
  columns: AssetCompositionColumn[]
  segments: string[]
  labelFor: (item: string) => string
  colorFor: (item: string) => string
}

function CompositionChart({ title, columns, segments, labelFor, colorFor }: CompositionChartProps) {
  const rows = toChartRows(columns)

  return (
    <div className="flex flex-col gap-2">
      <CardTitle>{title}</CardTitle>
      {columns.length === 0 ? (
        <div className="flex h-[240px] items-center justify-center text-sm text-muted-foreground sm:h-[280px]">
          표시할 구성비 데이터가 없습니다.
        </div>
      ) : (
        <>
          <ChartFrame
            kind="bar"
            data={rows}
            x="month"
            title={title}
            xFormat={fmtShortYearMonth}
            // "100%"는 모바일 축 글자(12px)에서 약 33px이라 recharts 눈금 여백(8px)을 더하면 32px 축에서 앞자리가 잘린다 — 기본 44px을 쓴다
            yFormat={(value) => `${value}%`}
            // 항목별 비율 합이 부동소수 오차로 100을 살짝 넘으면(100.00000000000001) recharts가 domain을 늘려
            // 맨 위 눈금이 긴 소수로 그려지고 축에서 앞자리가 잘려 "001%"처럼 보인다 — 0~100에 고정한다.
            yAxis={{ domain: [0, 100], allowDataOverflow: true, ticks: [0, 25, 50, 75, 100] }}
            tooltip={{
              cursor: { fill: 'var(--muted)' },
              labelFormatter: (label) => fmtShortYearMonth(String(label)),
              formatter: (value, name, item) => {
                const percent = typeof value === 'number' ? fmtDecimal(value, 1) : String(value)
                const isMobile = typeof window !== 'undefined' && window.innerWidth < SM_PX
                const amount = isMobile ? undefined : amountFromPayload(item?.payload, String(name))
                return [
                  <>
                    {percent}%
                    {typeof amount === 'number' && (
                      <>
                        {' ('}
                        <Amount value={amount} currency="KRW" revealable={false} />
                        {')'}
                      </>
                    )}
                  </>,
                  labelFor(String(name)),
                ]
              },
            }}
          >
            {segments.map((segment) => (
              <Bar
                key={segment}
                dataKey={segment}
                name={segment}
                stackId="composition"
                fill={colorFor(segment)}
                animationDuration={500}
                animationEasing="ease-out"
              />
            ))}
          </ChartFrame>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            {segments.map((segment) => (
              <span key={segment} className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full" style={{ backgroundColor: colorFor(segment) }} />
                {labelFor(segment)}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

interface Props {
  month?: string
  range?: TrendRange
}

export default function AssetCompositionInner({ month, range = 12 }: Props) {
  // 카테고리 구성비는 대출 포함, 자산군 구성비는 대출 제외 — 서버가 basis별로 나눠 계산한다. percent는 소수 2자리.
  const categoryQuery = useAssetCompositionQuery('CATEGORY', range, month)
  const assetClassQuery = useAssetCompositionQuery('ASSET_CLASS', range, month)
  const { labelOf } = useMeta()
  const categoryLabel = useAssetCategoryLabel()
  const stale = categoryQuery.isPlaceholderData || assetClassQuery.isPlaceholderData

  if (categoryQuery.isLoading || assetClassQuery.isLoading) {
    return <Skeleton data-testid="asset-composition-skeleton" className="h-[240px] sm:h-[280px]" />
  }

  const failedQuery = [categoryQuery, assetClassQuery].find((query) => query.isError && !query.data)
  if (failedQuery) {
    return <SectionError frame="inset" message="구성비 데이터를 불러오지 못했습니다." error={failedQuery.error} />
  }

  const categoryColumns = categoryQuery.data?.columns ?? []
  const assetClassColumns = assetClassQuery.data?.columns ?? []
  const assetClassSegments = collectPresentSegments(assetClassColumns)
  const category = collectCategorySegments(categoryColumns)

  return (
    <div aria-busy={stale} className="flex flex-col gap-6">
      <CompositionChart
        title="카테고리별 구성비"
        columns={categoryColumns}
        segments={category.segments}
        labelFor={categoryLabel}
        colorFor={(item) => assetCategoryColor(category.orderedIds, item)}
      />
      <CompositionChart
        title="자산군별 구성비"
        columns={assetClassColumns}
        segments={assetClassSegments}
        labelFor={(item) => labelOf('assetClasses', item)}
        colorFor={(item) => assetClassColor(item as AssetClass)}
      />
    </div>
  )
}
