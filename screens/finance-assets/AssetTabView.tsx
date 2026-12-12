'use client'

import { useRef, useState } from 'react'
import { useAssetSummaryQuery } from '@domains/finance/hooks/useFinanceQueries'
import { todayKst } from '@shared/lib/format'
import { AssetOverview } from '@screens/finance-assets/asset-overview/AssetOverview'
import { AssetTrend } from '@screens/finance-assets/asset-trend/AssetTrend'
import { AssetComposition } from '@screens/finance-assets/asset-composition/AssetComposition'
import { AssetRecordCheck } from '@screens/finance-assets/asset-record-check/AssetRecordCheck'
import { AssetRecordList } from '@screens/finance-assets/asset-record-list/AssetRecordList'
import { useFinancePeriod } from '@domains/finance/ui/FinancePeriodProvider'

// 자산 탭 본문 — page.tsx(Server)가 기본 월 요약을 프리페치해 감싼다.
export function AssetTabView() {
  // 월 없이 조회하면 서버가 최근 기록 월(month)로 응답한다 — 기본 월 결정용(page.tsx가 프리페치).
  const { data: latestSummary } = useAssetSummaryQuery()
  const today = todayKst()
  // 선택 월은 FinancePeriodProvider가 소유해 탭 전환 후에도 유지되고 새로고침엔 초기화된다
  // (수입/소비/저축탭과 공유). 사용자가 아직 안 골랐으면 기록이 있는 가장 최근 달로, 기록이
  // 아예 없으면 이번 달로 기본값을 잡는다.
  const { userMonth, setMonth, trendMonths, setTrendMonths } = useFinancePeriod()
  const selectedMonth = userMonth ?? latestSummary?.month ?? today.slice(0, 7)
  // 최근 기록 월을 직접 골라도 월 없는 키(프리페치분)를 그대로 쓴다 — 같은 응답을 두 키로 두 번 받지 않게
  const summaryMonth = userMonth && userMonth !== latestSummary?.month ? userMonth : undefined

  // 자산 요약의 카테고리 행 클릭 → 자산 기록 카테고리 필터. 두 카드가 공유하는 상태라 공통 부모인 여기가 소유한다.
  // 행이 최상위(L1) 카테고리라 경로는 그 id 하나다.
  const [categoryPath, setCategoryPath] = useState<string[]>([])
  // 클릭마다 목록을 다시 마운트해 이전에 걸어 둔 자산군·시장 필터를 초기화한다 — 남겨 두면 "투자 + 현금"처럼 빈 결과가 나온다.
  const [listResetKey, setListResetKey] = useState(0)
  const recordListRef = useRef<HTMLDivElement>(null)

  function handleMonthChange(month: string) {
    setMonth(month)
    setCategoryPath([])
  }

  function handleCategorySelect(categoryId: string) {
    setCategoryPath([categoryId])
    setListResetKey((key) => key + 1)
    const list = recordListRef.current
    list?.scrollIntoView({ block: 'start' })
    // 키보드·스크린리더 사용자의 포커스가 화면 밖 클릭 행에 남지 않도록 목록으로 옮긴다
    list?.focus({ preventScroll: true })
  }

  return (
    <div className="space-y-6">
      <AssetOverview month={selectedMonth} summaryMonth={summaryMonth} onMonthChange={handleMonthChange} today={today} selectedCategoryId={categoryPath[0]} onCategorySelect={handleCategorySelect} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AssetTrend month={selectedMonth} range={trendMonths} onRangeChange={setTrendMonths} />
        <AssetComposition month={selectedMonth} range={trendMonths} onRangeChange={setTrendMonths} />
      </div>
      <AssetRecordCheck month={selectedMonth} />
      <div ref={recordListRef} tabIndex={-1} className="scroll-mt-20 focus-visible:outline-none">
        <AssetRecordList key={listResetKey} month={selectedMonth} categoryPath={categoryPath} onCategoryPathChange={setCategoryPath} />
      </div>
    </div>
  )
}
