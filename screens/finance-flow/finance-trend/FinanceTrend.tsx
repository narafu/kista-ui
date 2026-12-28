'use client'

import dynamic from 'next/dynamic'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { chartLoader } from '@shared/ui/chart/chartLoader'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { cn } from '@shared/lib/utils'
import { MONTHLY_TREND_RANGE_OPTIONS, YEARLY_TREND_RANGE_OPTIONS } from '@domains/finance/lib/period'
import { useFlowTrendQuery } from '@domains/finance/hooks/useFinanceQueries'
import type { CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FinanceCategory, FinanceCategoryType } from '@domains/finance/model/types'
import type { Period, TrendRange } from '@domains/finance/lib/period'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'

const FinanceTrendInner = dynamic(chartLoader(() => import('./FinanceTrendInner').then((m) => m.default)), {
  ssr: false,
  loading: () => asyncFallback({ isLoading: true, skeleton: 'chart', fallbackClassName: 'min-h-[240px] flex-1 sm:min-h-[280px]' }),
})

interface Props {
  type: FinanceCategoryType
  range: TrendRange // 월간 모드: 개월 수, 연간 모드: 년 수
  onRangeChange: (range: TrendRange) => void
  // 카테고리별 선의 순번·색·이름용 — 추이 집계 자체는 서버가 한다.
  categoryTree: FinanceCategory[]
  index: CategoryIndex
  period: Period
  // 부모 쪽 준비 전(카테고리 로딩·기간 미확정) — 로딩으로 그리고 추이 조회도 미룬다.
  isLoading: boolean
  className?: string
}

export function FinanceTrend({ type, range, onRangeChange, categoryTree, index, period, isLoading, className }: Props) {
  // 제목 옆 갱신 중 표시용 — Inner와 같은 키라 요청은 한 번이다
  const isPlaceholderData = useFlowTrendQuery(type, period, range, { enabled: !isLoading }).isPlaceholderData
  return (
    <Surface size="compact" className={cn('flex flex-col gap-4 overflow-hidden text-sm', className)}>
      <div className="flex items-center justify-between gap-1 pb-3">
        <div className="flex items-center gap-2"><SectionTitle>{period.mode === 'yearly' ? '연도별 추이' : '월별 추이'}</SectionTitle><RefreshingStatus active={isPlaceholderData} /></div>
        <div>
          <SegmentedToggle
            aria-label="추이 기간"
            options={period.mode === 'yearly' ? YEARLY_TREND_RANGE_OPTIONS : MONTHLY_TREND_RANGE_OPTIONS}
            value={range}
            onChange={onRangeChange}
          />
        </div>
      </div>
      <div className="flex flex-1 flex-col">
        <FinanceTrendInner
          type={type}
          range={range}
          categoryTree={categoryTree}
          index={index}
          period={period}
          isLoading={isLoading}
        />
      </div>
    </Surface>
  )
}
