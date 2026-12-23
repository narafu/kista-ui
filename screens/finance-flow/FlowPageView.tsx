'use client'

import { useRef, useState } from 'react'
import { getCategoryPath } from '@domains/finance/lib/categoryTree'
import { FinanceSummary } from '@screens/finance-flow/finance-summary/FinanceSummary'
import { FinanceBudgetProgress } from '@screens/finance-flow/finance-budget-progress/FinanceBudgetProgress'
import { FinanceTrend } from '@screens/finance-flow/finance-trend/FinanceTrend'
import { FinanceRecordList } from '@screens/finance-flow/finance-record-list/FinanceRecordList'
import { useFinanceFlowData } from '@screens/finance-flow/useFinanceFlowData'
import type { FlowType } from '@domains/finance/model/types'

// income/expense/saving 3개 라우트가 type만 다르고 완전히 동일한 카드 조합을 쓴다 — 이 컴포넌트 하나를 공유한다.
export function FlowPageView({ type }: { type: FlowType }) {
  const {
    period,
    setPeriod,
    today,
    trendRange,
    setTrendRange,
    categoryIndex,
    categoryTree,
    isCategoriesLoading,
    isCategoriesError,
    categoriesError,
    isPeriodPending,
  } = useFinanceFlowData(type)

  // 예산 대비 카드 행 클릭 → 거래내역 필터. 두 카드가 공유하는 상태라 공통 부모인 여기가 소유한다.
  const [categoryPath, setCategoryPath] = useState<string[]>([])
  const [memoQuery, setMemoQuery] = useState('')
  const recordListRef = useRef<HTMLDivElement>(null)

  function handleCategorySelect(categoryId: string) {
    setCategoryPath(getCategoryPath(categoryTree, categoryId).map((c) => c.id))
    // 남은 메모 검색이 함께 걸리면 누른 카테고리의 내역이 비어 보인다
    setMemoQuery('')
    const list = recordListRef.current
    list?.scrollIntoView({ block: 'start' })
    // 키보드·스크린리더 사용자의 포커스가 화면 밖 클릭 행에 남지 않도록 목록으로 옮긴다
    list?.focus({ preventScroll: true })
  }

  return (
    <div className="space-y-6">
      <FinanceSummary
        type={type}
        isLoading={isPeriodPending}
        period={period}
        onPeriodChange={setPeriod}
        today={today}
      />
      <FinanceBudgetProgress
        type={type}
        period={period}
        isLoading={isPeriodPending || isCategoriesLoading}
        isError={isCategoriesError}
        error={categoriesError}
        onCategorySelect={handleCategorySelect}
        isKnownCategory={(categoryId) => categoryIndex.has(categoryId)}
      />
      <FinanceTrend
        type={type}
        range={trendRange}
        onRangeChange={setTrendRange}
        categoryTree={categoryTree}
        index={categoryIndex}
        period={period}
        isLoading={isPeriodPending || isCategoriesLoading}
      />
      <div ref={recordListRef} tabIndex={-1} className="scroll-mt-20 focus-visible:outline-none">
        <FinanceRecordList
          type={type}
          categoryTree={categoryTree}
          index={categoryIndex}
          period={period}
          isLoading={isPeriodPending || isCategoriesLoading}
          today={today}
          isError={isCategoriesError}
          error={categoriesError}
          categoryPath={categoryPath}
          onCategoryPathChange={setCategoryPath}
          memoQuery={memoQuery}
          onMemoQueryChange={setMemoQuery}
        />
      </div>
    </div>
  )
}
