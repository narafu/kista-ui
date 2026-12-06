'use client'

import { useMemo, useState } from 'react'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { Button } from '@/components/ui/button'
import { BudgetFormDialog } from '@domains/finance/manage-budgets/BudgetFormDialog'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { flowCategoryColor } from '@domains/finance/lib/colors'
import { sortCategoryTree } from '@domains/finance/lib/categoryTree'
import { useBudgetProgressQuery } from '@domains/finance/hooks/useFinanceQueries'
import type { BudgetProgressNode, FinanceCategory } from '@domains/finance/model/types'
import type { CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FlowType } from '@domains/finance/lib/budgetRoutes'
import type { Period } from '@domains/finance/lib/period'

interface Props {
  type: FlowType
  // 행 색상(루트 카테고리 순번) 계산용 카테고리 트리·인덱스 — 예산 대비 집계 자체는 서버가 한다.
  categoryTree: FinanceCategory[]
  index: CategoryIndex
  period: Period
  // 부모 쪽 준비 전(카테고리 로딩·기간 미확정) — 로딩으로 그리고 집계 조회도 미룬다.
  isLoading: boolean
  // 부모 쪽 실패(카테고리 조회 실패)
  isError: boolean
  // 카테고리 행 클릭 — 아래 거래내역 목록을 그 카테고리(하위 포함)로 필터한다. 상태는 FlowPageView(app)가 소유.
  onCategorySelect: (categoryId: string) => void
}

interface BreakdownBarProps {
  label: string
  actual: number
  allocated: number
  remaining: number
  percent: number
  color: string
  // 자체 예산이 없는 그룹(중간 카테고리) 행 — 하위 예산 합만 보여준다. 라벨은 굵게, 막대는 무채색, 숫자에 Σ.
  isGroup?: boolean
  // 소비는 예산을 넘으면 경고(빨강 "초과")지만, 수입·저축은 목표를 넘긴 것이라 좋은 신호다("초과 달성", 초록).
  overIsGood: boolean
}

// screens/finance-assets/asset-overview/AssetOverview.tsx의 로컬 BreakdownBar를 정본으로 복제하되
// 시맨틱을 예산 대비용(우측: 실적/할당, 잔여·초과)으로 바꿨다 — widget 간 import 금지 규칙에 따라
// 각 위젯이 각자 복제한다.
function BreakdownBar({ label, actual, allocated, remaining, percent, color, isGroup = false, overIsGood }: BreakdownBarProps) {
  const isOver = remaining < 0
  // 모바일: 1행 라벨·금액, 2행 전체 폭 막대 — 한 줄에 두면 금액 열이 폭을 다 써서 막대가 거의 사라진다.
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:flex-nowrap">
      <span className={cn('min-w-0 flex-1 truncate text-sm sm:w-24 sm:flex-none sm:shrink-0', isGroup ? 'font-medium text-foreground' : 'text-muted-foreground')}>{label}</span>
      <span className="order-last block h-2 basis-full overflow-hidden rounded-full bg-muted sm:order-none sm:flex-1">
        <span
          className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', isGroup && 'bg-muted-foreground/40')}
          style={isGroup ? { width: `${percent}%` } : { width: `${percent}%`, backgroundColor: color }}
        />
      </span>
      <span className="flex w-auto min-w-[9rem] shrink-0 flex-col items-end">
        <span className="text-sm font-medium tabular-nums">
          {/* Σ는 스크린리더가 "시그마"로 읽으므로 시각용으로만 두고 뜻은 sr-only로 전한다 */}
          {isGroup && <><span aria-hidden>Σ </span><span className="sr-only">하위 합계 </span></>}
          <span><Amount value={actual} currency="KRW" revealable={false} /> / <Amount value={allocated} currency="KRW" revealable={false} /></span>
        </span>
        <span
          className={cn(
            'text-xs tabular-nums',
            !isOver ? 'text-muted-foreground' : overIsGood ? 'text-status-ok' : 'text-destructive',
          )}
        >
          {isOver ? (
            <>{overIsGood ? '초과 달성' : '초과'} <Amount value={Math.abs(remaining)} currency="KRW" revealable={false} /></>
          ) : (
            <>잔여 <Amount value={remaining} currency="KRW" revealable={false} /></>
          )}
        </span>
      </span>
    </span>
  )
}

// depth별 들여쓰기 — 트리가 깊어져도 3단계 이상은 동일 들여쓰기로 묶는다.
const INDENT_BY_DEPTH = ['', 'pl-4', 'pl-8', 'pl-10'] as const

// 막대 차트까지 포함한 행 전체가 클릭 영역(카테고리 내역 보기)이라 공용 Button 대신 raw button + 이 클래스
const ROW_BUTTON_CLASS = 'block w-full rounded-md px-1 py-0.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

interface BudgetTreeRowProps {
  node: BudgetProgressNode
  orderedRootIds: string[]
  index: CategoryIndex
  onSelect: (categoryId: string) => void
  overIsGood: boolean
}

function BudgetTreeRow({ node, orderedRootIds, index, onSelect, overIsGood }: BudgetTreeRowProps) {
  return (
    <>
      <button
        type="button"
        onClick={() => onSelect(node.categoryId)}
        className={cn(ROW_BUTTON_CLASS, INDENT_BY_DEPTH[Math.min(node.depth, INDENT_BY_DEPTH.length - 1)])}
      >
        <BreakdownBar
          label={node.categoryName}
          actual={node.actual}
          allocated={node.allocated}
          remaining={node.remaining}
          percent={Math.min(node.usageRatio * 100, 100)}
          color={flowCategoryColor(orderedRootIds, index.get(node.categoryId)?.rootId ?? '')}
          isGroup={node.isGroup}
          overIsGood={overIsGood}
        />
        <span className="sr-only">내역 보기</span>
      </button>
      {node.children.map((child) => (
        <BudgetTreeRow key={child.categoryId} node={child} orderedRootIds={orderedRootIds} index={index} onSelect={onSelect} overIsGood={overIsGood} />
      ))}
    </>
  )
}

export function FinanceBudgetProgress({ type, categoryTree, index, period, isLoading, isError, onCategorySelect }: Props) {
  const { labelOf } = useMeta()
  // 예산 미설정 카테고리 빠른 등록 대상 — 닫힘 애니메이션 동안 본문이 바뀌지 않게 닫혀도 남겨 둔다
  const [addCategoryId, setAddCategoryId] = useState<string>()
  const [addOpen, setAddOpen] = useState(false)

  // 예산 카테고리 트리(자체 예산 노드·하위 합계 그룹 노드)와 예산 미설정 실적을 서버가 표시 순서대로 준다.
  const progressQuery = useBudgetProgressQuery(type, period, { enabled: !isLoading })
  const budgetTree = progressQuery.data?.nodes ?? []
  const unbudgeted = progressQuery.data?.unbudgeted ?? []
  const orderedRootIds = useMemo(() => sortCategoryTree(categoryTree).map((c) => c.id), [categoryTree])

  return (
    <Surface size="compact" className="flex flex-col gap-4 overflow-hidden text-sm">
      <div className="flex items-center gap-2 pb-3"><SectionTitle>{`${labelOf('financeCategoryTypes', type)} 예산 대비`}</SectionTitle><RefreshingStatus active={progressQuery.isPlaceholderData} /></div>
      <div aria-busy={progressQuery.isPlaceholderData}>
        {isLoading || progressQuery.isLoading ? (
          <LoadingRow />
        ) : isError || !progressQuery.data ? (
          <SectionError message="예산 대비 실적을 불러오지 못했습니다." />
        ) : (
          <div className="space-y-4">
            {budgetTree.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">설정한 예산이 없습니다. 예산 관리에서 예산을 등록하세요.</p>
            ) : (
              <div className="space-y-2">
                {budgetTree.map((node) => (
                  <BudgetTreeRow key={node.categoryId} node={node} orderedRootIds={orderedRootIds} index={index} onSelect={onCategorySelect} overIsGood={type !== 'EXPENSE'} />
                ))}
              </div>
            )}

            {unbudgeted.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">예산 미설정</p>
                <ul className="m-0 list-none space-y-1.5 p-0">
                  {unbudgeted.map((entry) => (
                    <li key={entry.categoryId} className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onCategorySelect(entry.categoryId)}
                        aria-label={`${entry.categoryName} 내역 보기`}
                        className={cn(ROW_BUTTON_CLASS, 'min-w-0 flex-1 truncate text-sm')}
                      >
                        {entry.categoryName}
                      </button>
                      <span className="shrink-0 text-sm tabular-nums text-muted-foreground"><Amount value={entry.amount} currency="KRW" /></span>
                      {/* 예산 없이 실적만 있는 카테고리 즉석 등록 — 카테고리만 프리필, 날짜·금액은 사용자가 입력 */}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`${entry.categoryName} 예산 추가`}
                        className="shrink-0"
                        // 갱신 중엔 이전 기간의 예산 미설정 목록이라 막는다 — 다이얼로그 트리거라 native disabled 대신 focusableWhenDisabled
                        disabled={progressQuery.isPlaceholderData}
                        focusableWhenDisabled
                        onClick={() => { setAddCategoryId(entry.categoryId); setAddOpen(true) }}
                      >
                        예산 추가
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      <BudgetFormDialog type={type} target={{ mode: 'create' }} open={addOpen} onClose={() => setAddOpen(false)} defaultCategoryId={addCategoryId} />
    </Surface>
  )
}
