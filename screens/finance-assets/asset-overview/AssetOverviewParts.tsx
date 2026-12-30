'use client'

import { MeterBar } from '@shared/ui/MeterBar'
import { ROW_BUTTON_CLASS } from '@shared/ui/rowButtonStyles'
import { cn } from '@shared/lib/utils'
import { Amount } from '@shared/ui/Amount'
import { orderedAssetCategoryIds } from '@domains/finance/lib/aggregate'
import { assetCategoryColor, assetClassColor } from '@domains/finance/lib/colors'
import { useAssetCategoryLookup } from '@domains/finance/hooks/useFinanceQueries'
import type { AssetMonthlySummary } from '@domains/finance/model/types'
import { KpiCard, KPI_AMOUNT_VALUE_CLASS } from '@shared/ui/kpi-card/KpiCard'
import { CardTitle } from '@shared/ui/CardTitle'

type Summary = AssetMonthlySummary
type CategoryBreakdown = AssetMonthlySummary['categoryBreakdown']
type AssetClassBreakdown = AssetMonthlySummary['assetClassBreakdown']
type LabelOf = (category: 'assetClasses', code: string) => string

interface BreakdownBarProps {
  label: string
  amount: number
  percent: number
  delta: number | null
  color: string
  // 행 전체가 버튼인 곳(카테고리 목록)에선 금액 보기 버튼을 중첩하지 않는다
  revealable?: boolean
}

function BreakdownBar({ label, amount, percent, delta, color, revealable = true }: BreakdownBarProps) {
  // 모바일: 1행 라벨·금액, 2행 전체 폭 막대 — 한 줄에 두면 막대가 60px 정도만 남아 비교가 되지 않는다(예산 대비 카드와 같은 배치)
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:flex-nowrap">
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground sm:w-24 sm:flex-none sm:shrink-0">{label}</span>
      <MeterBar percent={percent} color={color} className="order-last basis-full sm:order-none sm:flex-1" />
      <span className="flex w-32 shrink-0 flex-col items-end text-right">
        <span className="text-sm font-medium tabular-nums"><Amount value={amount} currency="KRW" revealable={revealable} /></span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {delta === null ? '-' : <Amount value={delta} currency="KRW" signed revealable={revealable} />}
        </span>
      </span>
    </span>
  )
}

// 증감은 색 없이 부호로만 보인다 — 빨강·파랑은 시세·손익 방향이라 부채·자산의 증감에 쓰면 뜻이 섞인다
function summaryDeltaLabel(delta: number) {
  return (
    <span className="text-muted-foreground tabular-nums">
      전월대비 <Amount value={delta} currency="KRW" signed />
    </span>
  )
}

export function SummaryKpis({ summary, previousSummary, labelOf }: {
  summary: Summary
  previousSummary: Summary | null
  labelOf: LabelOf
}) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <KpiCard
        label="순자산"
        value={<Amount value={summary.netWorth} currency="KRW" />}
        sub={previousSummary && summaryDeltaLabel(summary.netWorth - previousSummary.netWorth)}
        valueClassName={KPI_AMOUNT_VALUE_CLASS}
      />
      <KpiCard
        label="총자산"
        value={<Amount value={summary.totalAssets} currency="KRW" />}
        sub={previousSummary && summaryDeltaLabel(summary.totalAssets - previousSummary.totalAssets)}
        valueClassName={KPI_AMOUNT_VALUE_CLASS}
      />
      <KpiCard
        label="총부채"
        value={<Amount value={summary.totalLiabilities} currency="KRW" />}
        sub={previousSummary && summaryDeltaLabel(summary.totalLiabilities - previousSummary.totalLiabilities)}
        valueClassName={KPI_AMOUNT_VALUE_CLASS}
      />
      <KpiCard
        label="가장 큰 자산군"
        value={summary.largestAssetClass ? labelOf('assetClasses', summary.largestAssetClass.assetClass) : '-'}
        sub={summary.largestAssetClass ? <Amount value={summary.largestAssetClass.amount} currency="KRW" /> : undefined}
        valueClassName={KPI_AMOUNT_VALUE_CLASS}
      />
    </div>
  )
}

const percentOf = (amount: number, total: number) => (total > 0 ? (amount / total) * 100 : 0)

export function CategorySection({ breakdown, delta, selectedCategoryId, onCategorySelect }: {
  breakdown: CategoryBreakdown
  delta: (categoryId: string, amount: number) => number | null
  // 지금 자산 기록 목록을 필터 중인 카테고리 — 해당 행을 눌린 상태로 표시한다.
  selectedCategoryId: string | undefined
  // 카테고리 행 클릭 — 아래 자산 기록 목록을 그 카테고리로 필터한다. 상태는 페이지(app)가 소유.
  onCategorySelect: (categoryId: string) => void
}) {
  const { labelOf, isDeleted } = useAssetCategoryLookup()
  const total = breakdown.reduce((sum, entry) => sum + entry.amount, 0)
  // 서버가 고정 L1 4개 뒤에 사용자 루트·삭제된 루트를 붙여 준다 — 응답 순서 그대로 그리고 색도 그 순서로 매긴다(구성비 카드와 같은 색)
  const orderedIds = orderedAssetCategoryIds([breakdown])
  return (
    <div className="space-y-3">
      <CardTitle>카테고리별 현황</CardTitle>
      {/* 행 버튼의 좌우 여백(px-1)만큼 당겨 제목·자산군별 현황과 왼쪽 선을 맞춘다 */}
      <div className="-mx-1 space-y-3 sm:space-y-2">
        {breakdown.map((entry) => {
          const bar = (
            <BreakdownBar
              label={labelOf(entry.categoryId)}
              amount={entry.amount}
              percent={percentOf(entry.amount, total)}
              delta={delta(entry.categoryId, entry.amount)}
              color={assetCategoryColor(orderedIds, entry.categoryId)}
              revealable={false}
            />
          )
          // 삭제된 루트는 카테고리 필터로 고를 수 없어 행을 누르지 않게 둔다(합계에는 들어 있다)
          if (isDeleted(entry.categoryId)) {
            return <div key={entry.categoryId} className="px-1 py-0.5">{bar}</div>
          }
          return (
            <button
              key={entry.categoryId}
              type="button"
              onClick={() => onCategorySelect(entry.categoryId)}
              aria-pressed={entry.categoryId === selectedCategoryId}
              className={cn(ROW_BUTTON_CLASS, entry.categoryId === selectedCategoryId && 'bg-muted')}
            >
              {bar}
              <span className="sr-only">내역 보기</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function AssetClassSection({ breakdown, delta, labelOf }: {
  breakdown: AssetClassBreakdown
  delta: (assetClass: string, amount: number) => number | null
  labelOf: LabelOf
}) {
  const total = breakdown.reduce((sum, entry) => sum + entry.amount, 0)
  return (
    <div className="space-y-3">
      <CardTitle>자산군별 현황</CardTitle>
      {breakdown.length === 0 ? (
        <p className="text-sm text-muted-foreground">선택한 달의 자산군 기록이 없습니다.</p>
      ) : (
        <div className="space-y-3 sm:space-y-2">
          {breakdown.map((entry) => (
            <BreakdownBar
              key={entry.assetClass}
              label={labelOf('assetClasses', entry.assetClass)}
              amount={entry.amount}
              percent={percentOf(entry.amount, total)}
              delta={delta(entry.assetClass, entry.amount)}
              color={assetClassColor(entry.assetClass)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
