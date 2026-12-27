'use client'

import dynamic from 'next/dynamic'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { chartLoader } from '@shared/ui/chart/chartLoader'
import type { MarketChartCategory } from './marketChartCategories'
import type { MarketChartRange } from './marketChartRange'

const MarketChartCardInner = dynamic(chartLoader(() => import('./MarketChartCardInner').then((m) => m.default)), {
  ssr: false,
  loading: () => asyncFallback({ isLoading: true, skeleton: 'chart', fallbackClassName: 'h-[280px]' }),
})

interface Props {
  category: MarketChartCategory
  range: MarketChartRange
}

export function MarketChartCard({ category, range }: Props) {
  return (
    <Surface size="compact" className="flex flex-col gap-2">
      <MarketChartCardInner category={category} range={range} />
    </Surface>
  )
}
