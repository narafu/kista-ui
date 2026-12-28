'use client'

import dynamic from 'next/dynamic'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { chartLoader } from '@shared/ui/chart/chartLoader'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { cn } from '@shared/lib/utils'
import { MONTHLY_TREND_RANGE_OPTIONS } from '@domains/finance/lib/period'
import { useAssetCompositionQuery } from '@domains/finance/hooks/useFinanceQueries'
import type { TrendRange } from '@domains/finance/lib/period'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'

const AssetCompositionInner = dynamic(chartLoader(() => import('./AssetCompositionInner').then((m) => m.default)), {
  ssr: false,
  loading: () => asyncFallback({ isLoading: true, skeleton: 'chart', fallbackClassName: 'h-[240px] sm:h-[280px]' }),
})

interface Props {
  className?: string
  month?: string
  range: TrendRange
  onRangeChange: (range: TrendRange) => void
}

export function AssetComposition({ className, month, range, onRangeChange }: Props) {
  // 제목 옆 갱신 중 표시용 — Inner와 같은 키라 요청은 한 번이다
  const categoryRefreshing = useAssetCompositionQuery('CATEGORY', range, month).isPlaceholderData
  const assetClassRefreshing = useAssetCompositionQuery('ASSET_CLASS', range, month).isPlaceholderData
  return (
    <Surface size="flush" className={cn('flex flex-col gap-4 overflow-hidden py-4 text-sm', className)}>
      <div className="flex items-center justify-between gap-1 px-4 pb-3">
        <div className="flex items-center gap-2"><SectionTitle>월별 구성비</SectionTitle><RefreshingStatus active={categoryRefreshing || assetClassRefreshing} /></div>
        <div>
          <SegmentedToggle aria-label="구성비 기간" options={MONTHLY_TREND_RANGE_OPTIONS} value={range} onChange={onRangeChange} />
        </div>
      </div>
      <div className="px-4">
        <AssetCompositionInner month={month} range={range} />
      </div>
    </Surface>
  )
}
