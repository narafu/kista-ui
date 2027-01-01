'use client'

import { useMemo, useState } from 'react'
// 아래 AssetTrend.tsx의 next/dynamic({ ssr: false }) 셸이 이 파일 자체를 지연 로드한다.
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { krwYAxis } from '@shared/ui/chart/krwYAxis'
import { Line, type TooltipContentProps } from 'recharts'
import { type NameType, type ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { SectionError } from '@shared/ui/SectionError'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { fmtShortYearMonth } from '@shared/lib/format/date'
import { useAmountHiddenPreference } from '@shared/lib/hooks/use-amount-hidden'
import { Amount } from '@shared/ui/Amount'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { ASSET_CLASS_ORDER, orderedAssetCategoryIds } from '@domains/finance/lib/aggregate'
import { assetCategoryColor, assetClassColor } from '@domains/finance/lib/colors'
import { useAssetCategoryLabel, useAssetTrendQuery } from '@domains/finance/hooks/useFinanceQueries'
import type { AssetClass } from '@domains/finance/model/types'
import type { TrendRange } from '@domains/finance/lib/period'

// 선이 여러 개(순자산·전체)일 때 범례와 바로 대응되도록 항목 앞에 선 색 점을 둔다.
// 팔레트 색을 글자에 입히면 흰 배경 대비 4.5:1을 못 맞출 수 있어 금액 글자는 --foreground 그대로 둔다.
function TrendTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null
  // recharts 기본 정렬(name)은 "순자산"을 "총자산"보다 먼저 보여준다 — 그래프 위아래 순서와 맞추려고 금액 내림차순 정렬
  const items = [...payload].sort((a, b) => Number(b.value) - Number(a.value))
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-foreground shadow-[0_4px_12px_rgb(0_0_0/0.12)]">
      <p className="mb-0.5 text-xs text-muted-foreground">{fmtShortYearMonth(String(label))}</p>
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={String(item.dataKey)} className="flex items-center gap-2 text-sm font-semibold">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            {item.name} : <Amount value={Number(item.value)} currency="KRW" revealable={false} />
          </li>
        ))}
      </ul>
    </div>
  )
}

type TrendMode = 'netWorth' | 'category' | 'assetClass'

const MODE_OPTIONS: { value: TrendMode; label: string }[] = [
  { value: 'netWorth', label: '순자산' },
  { value: 'category', label: '카테고리별' },
  { value: 'assetClass', label: '자산군별' },
]

// 카테고리별/자산군별 보조 선택자의 '전체' — 항목별 추이를 색으로 구분해 한 차트에 모두 겹쳐 그린다
const ALL_SELECTOR = 'all'

interface Props {
  month?: string
  range?: TrendRange
}

export default function AssetTrendInner({ month, range = 12 }: Props) {
  // 서버가 점마다 순자산·총자산·루트 카테고리별·자산군별(0 포함) 금액을 모두 준다 — 모드 전환은 재조회 없이 고른다.
  const { data, isLoading, isError, error, isPlaceholderData } = useAssetTrendQuery(range, month)
  const { labelOf } = useMeta()
  const { masked } = useAmountHiddenPreference()
  const categoryLabel = useAssetCategoryLabel()
  const [mode, setMode] = useState<TrendMode>('netWorth')
  const [pickedSelector, setPickedSelector] = useState<string | null>(null)

  // 카테고리 항목은 응답의 루트 순서 — 고정 L1 4개 뒤에 사용자 루트·삭제된 루트가 붙는다(고정 목록으로 그리면 빠진다)
  const categoryIds = useMemo(() => orderedAssetCategoryIds((data?.points ?? []).map((point) => point.byCategory)), [data])
  const itemOptions: string[] = mode === 'category' ? categoryIds : mode === 'assetClass' ? ASSET_CLASS_ORDER : []
  const selectorOptions = itemOptions.length > 0 ? [ALL_SELECTOR, ...itemOptions] : []

  // 명시적으로 고른 값이 현재 모드의 선택지에 없으면(모드 전환 등) 첫 번째 선택지로 폴백한다.
  // useEffect로 state를 동기화하지 않고 렌더 중 파생값으로 계산한다.
  const effectiveSelector =
    mode === 'netWorth' ? null : pickedSelector && selectorOptions.includes(pickedSelector) ? pickedSelector : (selectorOptions[0] ?? null)

  const itemLabel = (option: string) =>
    mode === 'category' ? categoryLabel(option) : labelOf('assetClasses', option)
  const itemColor = (option: string) =>
    mode === 'category' ? assetCategoryColor(categoryIds, option) : assetClassColor(option as AssetClass)

  const selectorItems = selectorOptions.map((option) => ({
    value: option,
    label: option === ALL_SELECTOR ? '전체' : itemLabel(option),
  }))

  const isAll = effectiveSelector === ALL_SELECTOR

  // '전체'면 항목별 금액을 월 기준으로 합쳐 { month, [항목]: 금액 } 행으로 만든다.
  // 모든 달이 0인 항목은 선만 늘려 범례를 어지럽히므로 뺀다.
  const { trend, seriesKeys } = useMemo(() => {
    const points = data?.points ?? []
    const amountOf = (point: (typeof points)[number], item: string | null): number =>
      mode === 'category'
        ? (point.byCategory.find((entry) => entry.categoryId === item)?.amount ?? 0)
        : (point.byAssetClass.find((entry) => entry.assetClass === item)?.amount ?? 0)
    if (mode === 'netWorth') {
      return { trend: points.map((point) => ({ month: point.month, amount: point.netWorth, totalAssets: point.totalAssets })), seriesKeys: [] }
    }
    if (!isAll) {
      return { trend: points.map((point) => ({ month: point.month, amount: amountOf(point, effectiveSelector) })), seriesKeys: [] }
    }
    const keys = itemOptions.filter((option) => points.some((point) => amountOf(point, option) !== 0))
    const rows = keys.length === 0 ? [] : points.map((point) => ({
      month: point.month,
      ...Object.fromEntries(keys.map((option) => [option, amountOf(point, option)])),
    }))
    return { trend: rows, seriesKeys: keys }
    // itemOptions는 mode·data(categoryIds)로 결정돼 그 둘을 의존성에 둔다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mode, effectiveSelector, isAll])

  if (isLoading) {
    return <Skeleton data-testid="asset-trend-skeleton" className="min-h-[240px] sm:min-h-[280px]" />
  }
  if (isError && !data) {
    return <SectionError frame="inset" message="자산 추이를 불러오지 못했습니다." error={error} />
  }

  const plottedValues = trend.flatMap(({ month: _month, ...amounts }) => Object.values<number>(amounts))

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedToggle
          aria-label="추이 기준"
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          className="grid w-full grid-cols-3 sm:w-64"
        />
        {mode !== 'netWorth' && selectorItems.length > 0 && (
          <Select
            items={selectorItems}
            value={effectiveSelector}
            onValueChange={(value) => { if (value) setPickedSelector(value) }}
          >
            <SelectTrigger size="compact" aria-label={mode === 'category' ? '카테고리' : '자산군'} className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {selectorItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      <div aria-busy={isPlaceholderData} className="flex flex-1 flex-col">
      {trend.length === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <p className="text-sm text-muted-foreground">표시할 추이 데이터가 없습니다.</p>
        </div>
      ) : (
        <ChartFrame
          data={trend}
          x="month"
          title="월별 추이"
          height="fill"
          xFormat={fmtShortYearMonth}
          yAxis={krwYAxis(plottedValues, masked)}
          legend={mode === 'netWorth' || isAll}
          // hover 가독성 — 세로 가이드선 + 강조 점 + 큰 금액 글씨로 어느 달의 값인지 바로 읽히게 한다
          tooltip={{
            content: (props) => <TrendTooltip {...props} />,
            cursor: { stroke: 'var(--muted-foreground)', strokeWidth: 1, strokeDasharray: '4 4' },
          }}
        >
          {isAll && seriesKeys.map((key) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              name={itemLabel(key)}
              stroke={itemColor(key)}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2, fill: itemColor(key) }}
              animationDuration={500}
              animationEasing="ease-out"
            />
          ))}
          {mode === 'netWorth' && (
            <Line
              type="monotone"
              dataKey="totalAssets"
              name="총자산"
              stroke="var(--muted-foreground)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={false}
              activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2, fill: 'var(--muted-foreground)' }}
              animationDuration={500}
              animationEasing="ease-out"
            />
          )}
          {!isAll && <Line
            type="monotone"
            dataKey="amount"
            name={mode === 'netWorth' ? '순자산' : '금액'}
            stroke="var(--chart-1)"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 6, stroke: 'var(--card)', strokeWidth: 2, fill: 'var(--chart-1)' }}
            animationDuration={500}
            animationEasing="ease-out"
          />}
        </ChartFrame>
      )}
      </div>
    </div>
  )
}
