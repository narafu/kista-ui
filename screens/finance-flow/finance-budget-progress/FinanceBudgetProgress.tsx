'use client'

import { MeterBar } from '@shared/ui/MeterBar'
import { ROW_BUTTON_CLASS } from '@shared/ui/rowButtonStyles'
import { useState } from 'react'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { useConfirmDialog } from '@shared/lib/hooks/use-confirm-dialog'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { Button } from '@/components/ui/button'
import { LazyBudgetFormDialog, usePreloadBudgetFormDialog } from '@domains/finance/manage-budgets/LazyBudgetFormDialog'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useBudgetProgressQuery } from '@domains/finance/hooks/useFinanceQueries'
import type { BudgetProgressNode, FinanceBudget, FlowType } from '@domains/finance/model/types'
import { periodRange, type Period } from '@domains/finance/lib/period'
import { budgetPeriodText } from '@domains/finance/lib/budgetPeriod'
import { DELETED_CATEGORY_SUFFIX } from '@domains/finance/lib/categoryIndex'

interface Props {
  type: FlowType
  period: Period
  // 부모 쪽 준비 전(카테고리 로딩·기간 미확정) — 로딩으로 그리고 집계 조회도 미룬다.
  isLoading: boolean
  // 부모 쪽 실패(카테고리 조회 실패)
  isError: boolean
  error?: unknown
  // 카테고리 행 클릭 — 아래 거래내역 목록을 그 카테고리(하위 포함)로 필터한다. 상태는 FlowPageView(app)가 소유.
  onCategorySelect: (categoryId: string) => void
  // 카테고리 목록(활성)에 있는가 — 서버는 삭제된 카테고리의 예산·실적도 집계에 넣는다. 없는 것은 이름에 "(삭제됨)"을 붙이고
  // 필터·예산 추가를 막는다(목록 필터로 고를 수 없고, 삭제된 카테고리로는 예산을 새로 만들 수 없다 — 서버 404).
  // 남은 개인 예산은 여기서만 지울 수 있다(그룹 예산은 지울 화면이 없다) — 예산 응답에 유형이 없어 예산 관리 목록에는 싣지 못한다
  isKnownCategory: (categoryId: string) => boolean
}

// 서버가 주는 이름(삭제된 카테고리도 원래 이름)에 목록 밖이면 표시를 붙인다
function displayName(name: string, known: boolean): string {
  return known ? name : `${name}${DELETED_CATEGORY_SUFFIX}`
}

interface BreakdownBarProps {
  label: string
  actual: number
  allocated: number
  remaining: number
  /** 실제 사용률(%, 서버 usageRatio × 100) — 막대는 100에서 멈추지만 글자는 120%처럼 그대로 보인다 */
  usagePercent: number
  // 자체 예산이 없는 그룹(중간 카테고리) 행 — 하위 예산 합만 보여준다. 라벨은 굵게, 막대는 무채색, 숫자에 Σ.
  isGroup?: boolean
  // 소비는 예산을 넘으면 경고(빨강 "초과")지만, 수입·저축은 목표를 넘긴 것이라 좋은 신호다("초과 달성", 초록).
  overIsGood: boolean
}

// 자산 화면(asset-overview/AssetOverviewParts)의 BreakdownBar와 막대(MeterBar)만 같고, 우측은 예산 대비(실적/할당, 잔여·초과)다.
// 막대 색은 의미로만 정한다 — 진행은 브랜드 한 가지(--progress), 소비 초과만 위험색, 수입·저축 초과 달성은 성공색.
// 카테고리별 색이나 파랑을 쓰면 시세의 하락(파랑)과 뜻이 섞이고, 초과 항목이 정상 항목과 같은 색이 돼 눈에 띄지 않는다.
// 소비 예산은 90%를 넘으면 초과 전에 미리 알 수 있게 주의색으로 칠한다(초과=빨강과 구분)
const NEAR_LIMIT_PERCENT = 90

function barFillClass(isGroup: boolean, isOver: boolean, overIsGood: boolean, nearLimit: boolean): string {
  if (isGroup) return 'bg-muted-foreground/40'
  if (!isOver) return nearLimit ? 'bg-warn' : 'bg-progress'
  return overIsGood ? 'bg-status-ok' : 'bg-status-error'
}

function isNearLimit(remaining: number, usagePercent: number, overIsGood: boolean): boolean {
  return remaining >= 0 && !overIsGood && usagePercent >= NEAR_LIMIT_PERCENT
}

/** 실적/할당과 사용률·잔여(초과) 두 줄 — 카테고리 행과 카드 제목 옆 전체 합계가 같은 표기를 쓴다 */
function BudgetFigures({ actual, allocated, remaining, usagePercent, isGroup = false, overIsGood, revealable }: Omit<BreakdownBarProps, 'label'> & {
  // 행 전체가 버튼인 곳은 금액 보기 버튼을 중첩할 수 없어 false
  revealable: boolean
}) {
  const isOver = remaining < 0
  const nearLimit = !isGroup && isNearLimit(remaining, usagePercent, overIsGood)
  return (
    <span className="flex w-auto min-w-[9rem] shrink-0 flex-col items-end">
      <span className="text-sm font-medium tabular-nums">
        {/* Σ는 스크린리더가 "시그마"로 읽으므로 시각용으로만 두고 뜻은 sr-only로 전한다 */}
        {isGroup && <><span aria-hidden>Σ </span><span className="sr-only">하위 합계 </span></>}
        <span><Amount value={actual} currency="KRW" revealable={revealable} /> / <Amount value={allocated} currency="KRW" revealable={revealable} /></span>
      </span>
      <span className="flex items-baseline gap-1 text-xs tabular-nums">
        {allocated > 0 && <span className="text-muted-foreground">{Math.round(usagePercent)}% ·</span>}
        <span className={!isOver ? (nearLimit ? 'text-warn' : 'text-muted-foreground') : overIsGood ? 'text-status-ok' : 'text-destructive'}>
          {isOver ? (
            <>{overIsGood ? '초과 달성' : '초과'} <Amount value={Math.abs(remaining)} currency="KRW" revealable={revealable} /></>
          ) : (
            <>잔여 <Amount value={remaining} currency="KRW" revealable={revealable} /></>
          )}
        </span>
      </span>
    </span>
  )
}

function BreakdownBar({ label, actual, allocated, remaining, usagePercent, isGroup = false, overIsGood }: BreakdownBarProps) {
  const isOver = remaining < 0
  const nearLimit = !isGroup && isNearLimit(remaining, usagePercent, overIsGood)
  // 모바일: 1행 라벨·금액, 2행 전체 폭 막대 — 한 줄에 두면 금액 열이 폭을 다 써서 막대가 거의 사라진다.
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 sm:flex-nowrap">
      <span className={cn('min-w-0 flex-1 truncate text-sm sm:w-24 sm:flex-none sm:shrink-0', isGroup ? 'font-medium text-foreground' : 'text-muted-foreground')}>{label}</span>
      <MeterBar
        percent={Math.min(usagePercent, 100)}
        className="order-last basis-full sm:order-none sm:flex-1"
        fillClassName={barFillClass(isGroup, isOver, overIsGood, nearLimit)}
      />
      <BudgetFigures actual={actual} allocated={allocated} remaining={remaining} usagePercent={usagePercent} isGroup={isGroup} overIsGood={overIsGood} revealable={false} />
    </span>
  )
}

// depth별 들여쓰기 — 트리가 깊어져도 3단계 이상은 동일 들여쓰기로 묶는다.
const INDENT_BY_DEPTH = ['', 'pl-4', 'pl-8', 'pl-10'] as const

interface BudgetTreeRowProps {
  node: BudgetProgressNode
  onSelect: (categoryId: string) => void
  isKnownCategory: (categoryId: string) => boolean
  overIsGood: boolean
  showUnused: boolean
  // 삭제된 카테고리에 남은 내 개인 예산(카테고리 id → 예산). 받기 전이면 undefined라 삭제 버튼을 두지 않는다
  leftoverBudgets?: ReadonlyMap<string, FinanceBudget>
  // 갱신 중이면 행은 이전 기간인데 지울 예산은 새 기간으로 고른 것이라 막는다
  deleteDisabled: boolean
  onDeleteBudget: (target: LeftoverBudget) => void
}

interface LeftoverBudget {
  budget: FinanceBudget
  categoryName: string
}

// 조회 기간에 걸치는 내 개인 예산을 카테고리마다 하나씩(시작일이 가장 늦은 것) 고른다. node.budgetId는 그룹 예산을 가리킬 수 있어 쓰지 않는다
function personalBudgetByCategory(budgets: FinanceBudget[], period: Period): Map<string, FinanceBudget> {
  const { from, to } = periodRange(period)
  return new Map(budgets
    .filter((b) => !b.groupId && b.applyStartDate <= to && (!b.applyEndDate || b.applyEndDate >= from))
    .sort((a, b) => a.applyStartDate.localeCompare(b.applyStartDate))
    .map((b) => [b.categoryId, b]))
}

function hasLeftoverBudget(nodes: BudgetProgressNode[], isKnownCategory: (categoryId: string) => boolean): boolean {
  return nodes.some((node) => (!!node.budgetId && !isKnownCategory(node.categoryId)) || hasLeftoverBudget(node.children, isKnownCategory))
}

// 실적이 0원인 서브트리(자기와 모든 하위가 0원) — 기본으로 접어 쓴 항목이 먼저 보이게 한다
function isUnused(node: BudgetProgressNode): boolean {
  return node.actual === 0 && node.children.every(isUnused)
}

function countUnused(nodes: BudgetProgressNode[]): number {
  return nodes.reduce((sum, node) => sum + (isUnused(node) ? 1 : countUnused(node.children)), 0)
}

function BudgetTreeRow({ node, onSelect, isKnownCategory, overIsGood, showUnused, leftoverBudgets, deleteDisabled, onDeleteBudget }: BudgetTreeRowProps) {
  if (!showUnused && isUnused(node)) return null
  const known = isKnownCategory(node.categoryId)
  // 행의 할당은 그 카테고리 예산의 합이고 지우는 것은 그중 하나다 — 어느 예산을 지우는지 확인창이 밝힌다
  const leftover = node.budgetId ? leftoverBudgets?.get(node.categoryId) : undefined
  const indent = INDENT_BY_DEPTH[Math.min(node.depth, INDENT_BY_DEPTH.length - 1)]
  const bar = (
    <BreakdownBar
      label={displayName(node.categoryName, known)}
      actual={node.actual}
      allocated={node.allocated}
      remaining={node.remaining}
      usagePercent={node.usageRatio * 100}
      isGroup={node.isGroup}
      overIsGood={overIsGood}
    />
  )
  return (
    <>
      {known ? (
        <button type="button" onClick={() => onSelect(node.categoryId)} className={cn(ROW_BUTTON_CLASS, indent)}>
          {bar}
          <span className="sr-only">내역 보기</span>
        </button>
      ) : (
        // 모바일은 버튼을 아랫줄에 둔다 — 한 줄이면 이름이 한 글자로 줄어든다
        <div className={cn('flex flex-col items-end gap-1.5 px-1 py-0.5 sm:flex-row sm:items-center sm:gap-2', indent)}>
          <div className="w-full min-w-0 sm:flex-1">{bar}</div>
          {leftover && (
            <Button type="button" variant="destructive" size="sm" aria-label={`${node.categoryName} 예산 삭제`} className="shrink-0" disabled={deleteDisabled} focusableWhenDisabled onClick={() => onDeleteBudget({ budget: leftover, categoryName: node.categoryName })}>
              예산 삭제
            </Button>
          )}
        </div>
      )}
      {node.children.map((child) => (
        <BudgetTreeRow key={child.categoryId} node={child} onSelect={onSelect} isKnownCategory={isKnownCategory} overIsGood={overIsGood} showUnused={showUnused} leftoverBudgets={leftoverBudgets} deleteDisabled={deleteDisabled} onDeleteBudget={onDeleteBudget} />
      ))}
    </>
  )
}

export function FinanceBudgetProgress({ type, period, isLoading, isError, error, onCategorySelect, isKnownCategory }: Props) {
  const { labelOf } = useMeta()
  // 예산 미설정 카테고리 빠른 등록 대상 — 닫힘 애니메이션 동안 본문이 바뀌지 않게 닫혀도 남겨 둔다
  const [addCategoryId, setAddCategoryId] = useState<string>()
  const [addOpen, setAddOpen] = useState(false)
  const deleteDialog = useConfirmDialog<LeftoverBudget>()
  const deleteMutation = $api.useMutation('delete', '/api/finance/budgets/{id}')
  usePreloadBudgetFormDialog()
  // 0원(아직 안 쓴) 예산 항목 펼침 — 그 순간만 의미 있는 화면 상태라 URL이 아니라 useState
  const [showUnused, setShowUnused] = useState(false)

  // 예산 카테고리 트리(자체 예산 노드·하위 합계 그룹 노드)와 예산 미설정 실적을 서버가 표시 순서대로 준다.
  const progressQuery = useBudgetProgressQuery(type, period, { enabled: !isLoading })
  const budgetTree = progressQuery.data?.nodes ?? []
  const unbudgeted = progressQuery.data?.unbudgeted ?? []
  const budgetsQuery = $api.useQuery('get', '/api/finance/budgets', undefined, { enabled: hasLeftoverBudget(budgetTree, isKnownCategory) })
  // 그룹 예산은 뺀다 — 목록에 없는 카테고리가 삭제된 것인지, 다른 구성원이 쓰고 있는 개인 카테고리인지 응답으로 구분할 수 없고 삭제는 복구되지 않는다
  const leftoverBudgets = budgetsQuery.data && personalBudgetByCategory(budgetsQuery.data.items, period)
  const unusedCount = countUnused(budgetTree)
  // 전체 합계는 서버 총계를 그대로 그린다. 실적은 예산 미설정 내역까지 포함해 요약 카드의 합계와 같다.
  // 예산이 하나도 없으면 비교할 대상이 없어 두지 않는다
  const total = !isLoading && !isError && progressQuery.data?.total.allocated ? progressQuery.data.total : undefined
  const overIsGood = type !== 'EXPENSE'

  return (
    <Surface size="compact" className="flex flex-col gap-4 overflow-hidden text-sm">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 pb-3">
        <div className="flex items-center gap-2"><SectionTitle>{`${labelOf('financeCategoryTypes', type)} 예산 대비`}</SectionTitle><RefreshingStatus active={progressQuery.isPlaceholderData} /></div>
        {total && (
          <div role="group" aria-label="전체 합계" aria-busy={progressQuery.isPlaceholderData} className="ml-auto flex flex-col items-end pr-1">
            <BudgetFigures
              actual={total.actual}
              allocated={total.allocated}
              remaining={total.remaining}
              usagePercent={total.usageRatio * 100}
              overIsGood={overIsGood}
              revealable
            />
            {/* 아래 행들의 합과 다른 이유를 밝힌다 */}
            {total.unbudgeted > 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">예산 미설정 <Amount value={total.unbudgeted} currency="KRW" /> 포함</span>
            )}
          </div>
        )}
      </div>
      <div aria-busy={progressQuery.isPlaceholderData}>
        {isLoading || progressQuery.isLoading ? (
          <LoadingRow />
        ) : isError || !progressQuery.data ? (
          <SectionError frame="inset" message="예산 대비 실적을 불러오지 못했습니다." error={isError ? error : progressQuery.error} />
        ) : (
          <div className="space-y-4">
            {budgetTree.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">설정한 예산이 없습니다. 예산 관리에서 예산을 등록하세요.</p>
            ) : (
              <div className="space-y-2">
                {budgetTree.map((node) => (
                  <BudgetTreeRow key={node.categoryId} node={node} onSelect={onCategorySelect} isKnownCategory={isKnownCategory} overIsGood={overIsGood} showUnused={showUnused} leftoverBudgets={leftoverBudgets} deleteDisabled={progressQuery.isPlaceholderData} onDeleteBudget={deleteDialog.request} />
                ))}
                {unusedCount > 0 && (
                  <div className="flex justify-center pt-2">
                    <Button type="button" variant="outline" aria-expanded={showUnused} onClick={() => setShowUnused((v) => !v)}>
                      {showUnused ? '0원 항목 접기' : `0원 항목 ${unusedCount}개 더 보기`}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {unbudgeted.length > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">예산 미설정</p>
                <ul className="m-0 list-none space-y-1.5 p-0">
                  {unbudgeted.map((entry) => isKnownCategory(entry.categoryId) ? (
                    <li key={entry.categoryId} className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onCategorySelect(entry.categoryId)}
                        aria-label={`${entry.categoryName} 내역 보기`}
                        className={cn(ROW_BUTTON_CLASS, 'min-w-0 flex-1 truncate text-sm max-lg:min-h-10')}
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
                  ) : (
                    // 삭제된 카테고리의 실적 — 합계에는 들어 있지만 필터로 고를 수도, 예산을 새로 걸 수도 없다
                    <li key={entry.categoryId} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 flex-1 truncate px-1 py-0.5 text-sm text-muted-foreground">{displayName(entry.categoryName, false)}</span>
                      <span className="shrink-0 text-sm tabular-nums text-muted-foreground"><Amount value={entry.amount} currency="KRW" /></span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
      {deleteDialog.target && (
        <ConfirmDialog
          open
          onOpenChange={deleteDialog.onOpenChange}
          title="예산을 삭제하시겠습니까?"
          description={
            <>
              {deleteDialog.target.categoryName} 예산({budgetPeriodText(deleteDialog.target.budget)}, <Amount value={deleteDialog.target.budget.amount} currency="KRW" />)을 삭제합니다.{' '}
              삭제한 예산은 복구할 수 없습니다.
            </>
          }
          mutation={deleteMutation}
          variables={{ params: { path: { id: deleteDialog.target.budget.id } } }}
          onSuccess={() => toast.success('예산을 삭제했습니다')}
        />
      )}
      <LazyBudgetFormDialog type={type} target={{ mode: 'create' }} open={addOpen} onClose={() => setAddOpen(false)} defaultCategoryId={addCategoryId} />
    </Surface>
  )
}
