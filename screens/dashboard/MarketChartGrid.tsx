'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { cn } from '@shared/lib/utils'
import { useMediaQuery } from '@shared/lib/hooks/use-media-query'
import { BELOW_LG_QUERY } from '@shared/lib/breakpoints'
import { MarketChartCard } from './MarketChartCard'
import { MARKET_CHART_CATEGORIES } from './marketChartCategories'
import { DEFAULT_MARKET_CHART_RANGE, MARKET_CHART_RANGES, type MarketChartRange } from './marketChartRange'

// 모바일에서 처음 펼쳐 두는 차트 수 — 나머지는 "시장 차트 더 보기"로 접어 홈 스크롤을 줄인다(PC는 2~3열이라 모두 보인다)
const MOBILE_VISIBLE_COUNT = 2

// 시장 차트 6장의 기간은 구역 제목 옆 한 곳에서 일괄로 고른다 — 카드마다 기간 버튼 줄을 두면 카드 머리가 무거워진다
export function MarketChartGrid() {
  const [range, setRange] = useState<MarketChartRange>(DEFAULT_MARKET_CHART_RANGE)
  const [expanded, setExpanded] = useState(false)
  const isMobile = useMediaQuery(BELOW_LG_QUERY)

  return (
    <section aria-labelledby="market-charts-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle id="market-charts-title">시장 차트</SectionTitle>
        <SegmentedToggle
          aria-label="시장 차트 기간"
          options={[...MARKET_CHART_RANGES]}
          value={range}
          onChange={setRange}
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {MARKET_CHART_CATEGORIES.map((category, i) => {
          // 접기는 CSS로 한다 — 서버는 화면 폭을 몰라 JS로 거르면 모바일에서 하이드레이션 직후 카드 4장이 빠지며 화면이 튄다.
          // 숨은 카드는 모바일에서 차트를 마운트하지 않아 시세 요청도 나가지 않는다
          const folded = !expanded && i >= MOBILE_VISIBLE_COUNT
          return (
            <div key={category.title} className={cn('grid', folded && 'max-lg:hidden')}>
              {!(folded && isMobile) && <MarketChartCard category={category} range={range} />}
            </div>
          )
        })}
      </div>
      {/* 접힌 목록 펼치기는 앱의 다른 "더 보기"(AccountsGrid·LoadMoreButton)처럼 가운데 outline 버튼 */}
      <div className="flex justify-center lg:hidden">
        <Button type="button" variant="outline" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? '시장 차트 접기' : `시장 차트 ${MARKET_CHART_CATEGORIES.length - MOBILE_VISIBLE_COUNT}개 더 보기`}
        </Button>
      </div>
    </section>
  )
}
