'use client'

import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { $api } from '@shared/api/client'
import { Badge } from '@shared/ui/Badge'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { ShareableRowActions } from '@domains/finance/ui/ShareableRowActions'
import { GroupSharedBadge } from '@domains/finance/ui/GroupSharedBadge'
import { ALL_FILTER_VALUE, CascadingCategorySelect } from '@domains/finance/ui/CascadingCategorySelect'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { PAGE_SIZE } from '@shared/lib/date-range'
import { fmtKrw, todayKst } from '@shared/lib/format'
import { useConfirmDialog } from '@shared/lib/hooks/use-confirm-dialog'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { collectSubtreeIds, getCascadeLevels, getCategoryPath } from '@domains/finance/lib/categoryTree'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import type { FinanceBudget, FinanceCategory } from '@domains/finance/model/types'
import type { FlowType } from '@domains/finance/lib/budgetRoutes'
import { BudgetFormDialog, type BudgetFormTarget } from './BudgetFormDialog'

// 조회 전·실패 시 useMemo 의존성 참조를 고정한다
const EMPTY_BUDGETS: FinanceBudget[] = []
const EMPTY_CATEGORIES: FinanceCategory[] = []

interface Props {
  type: FlowType
}

// 추가·복제·수정 폼 대화상자 — 목록 데이터가 이미 캐시에 있어 행에서 바로 초기값을 넘긴다
type FormTarget = BudgetFormTarget

type BudgetStatus = 'UPCOMING' | 'ACTIVE' | 'ENDED'
type StatusFilter = 'ALL' | BudgetStatus

const STATUS_VALUES: StatusFilter[] = ['ALL', 'UPCOMING', 'ACTIVE', 'ENDED']
const parseStatus = (raw: string | null): StatusFilter => STATUS_VALUES.find((v) => v === raw) ?? 'ACTIVE'

// 시작 전(예정)을 따로 둔다 — 진행중이 아니면 전부 종료로 묶으면 시작일이 미래인 예산이 "종료"에 섞인다.
function budgetStatus(budget: FinanceBudget, today: string): BudgetStatus {
  if (budget.applyStartDate > today) return 'UPCOMING'
  if (budget.applyEndDate && budget.applyEndDate < today) return 'ENDED'
  return 'ACTIVE'
}

// 예산 유형은 이 컴포넌트가 스스로 고르지 않는다 — 호출 라우트(/finance/budgets/[type])가
// 경로에서 고정된 type을 넘긴다(설정 화면의 독립 세그먼트 UI는 폐기).
export function BudgetManager({ type }: Props) {
  const categoriesQuery = $api.useQuery('get', '/api/finance/categories', { params: { query: { type } } })
  const categories = categoriesQuery.data?.items ?? EMPTY_CATEGORIES
  const budgetsQuery = $api.useQuery('get', '/api/finance/budgets')
  const allBudgets = budgetsQuery.data?.items ?? EMPTY_BUDGETS
  // 여러 하위 컴포넌트가 공유하는 값이 아니라 이 컴포넌트 하나만 쓰므로 직접 호출한다.
  const today = todayKst()

  const budgets = allBudgets.filter((b) => getCategoryPath(categories, b.categoryId).length > 0)

  // 새로고침·뒤로가기에도 필터가 남도록 URL에 둔다. 기본값은 생략한다.
  const [statusFilter, setStatusParam] = useUrlState('status', parseStatus)
  const [categoryParam, setCategoryParam] = useUrlState('category')
  // 보여 줄 건수 — 필터가 바뀌면 처음 건수로 돌아간다
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  // 경로는 URL에 마지막 id 하나만 두고 트리에서 복원한다 — 트리에 없는 id면 빈 경로(전체)로 폴백
  const categoryPath = useMemo(
    () => (categoryParam ? getCategoryPath(categories, categoryParam).map((c) => c.id) : []),
    [categories, categoryParam],
  )

  function setCategoryPath(path: string[]) {
    setCategoryParam(path.at(-1) ?? null)
    setVisibleCount(PAGE_SIZE)
  }
  function setStatusFilter(value: StatusFilter) {
    setStatusParam(value === 'ACTIVE' ? null : value)
    setVisibleCount(PAGE_SIZE)
  }

  // 계단식 카테고리 필터: 특정 depth에서 멈추면 그 하위 전부를 포함해 매칭한다(AssetRecordList와 동일 패턴).
  const cascadeLevels = useMemo(() => getCascadeLevels(categories, categoryPath), [categories, categoryPath])
  const categorySubtreeIds = useMemo(() => {
    if (categoryPath.length === 0) return null
    return new Set(collectSubtreeIds(categories, categoryPath[categoryPath.length - 1]))
  }, [categories, categoryPath])

  const filtered = useMemo(() => budgets.filter((b) =>
    (categorySubtreeIds === null || categorySubtreeIds.has(b.categoryId)) &&
    (statusFilter === ALL_FILTER_VALUE || budgetStatus(b, today) === statusFilter),
  ), [budgets, categorySubtreeIds, statusFilter, today])

  const paged = filtered.slice(0, visibleCount)

  // 대상은 닫힌 뒤에도 남겨 둔다 — 닫힘 애니메이션 동안 제목·본문이 "예산 추가"로 바뀌지 않게
  const [formTarget, setFormTarget] = useState<FormTarget>({ mode: 'create' })
  const [formOpen, setFormOpen] = useState(false)
  const openForm = (target: FormTarget) => { setFormTarget(target); setFormOpen(true) }
  const deleteDialog = useConfirmDialog<FinanceBudget>()
  const deleteMutation = $api.useMutation('delete', '/api/finance/budgets/{id}')
  const shareMutation = $api.useMutation('patch', '/api/finance/budgets/{id}/share')
  const unshareMutation = $api.useMutation('patch', '/api/finance/budgets/{id}/unshare')
  const canShare = useCanShareToGroup()

  function handleShare(id: string) {
    shareMutation.mutate({ params: { path: { id } } }, { onSuccess: () => toast.success('그룹에 공유했습니다') })
  }

  function handleUnshare(id: string) {
    unshareMutation.mutate({ params: { path: { id } } }, { onSuccess: () => toast.success('개인 소유로 되돌렸습니다') })
  }

  function handleDelete() {
    if (!deleteDialog.target) return
    deleteMutation.mutate({ params: { path: { id: deleteDialog.target.id } } }, {
      onSuccess: () => {
        toast.success('예산을 삭제했습니다')
        deleteDialog.close()
      },
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <CascadingCategorySelect levels={cascadeLevels} path={categoryPath} onPathChange={setCategoryPath} className="min-w-0 grow basis-[calc(50%-0.25rem)] sm:w-36 sm:grow-0 sm:basis-auto" />
        <Select
          items={[
            { value: 'ALL', label: '전체 상태' },
            { value: 'UPCOMING', label: '예정' },
            { value: 'ACTIVE', label: '진행중' },
            { value: 'ENDED', label: '종료' },
          ]}
          value={statusFilter}
          onValueChange={(value) => { if (value) setStatusFilter(value as StatusFilter) }}
        >
          <SelectTrigger aria-label="적용 상태" className="min-w-0 grow basis-[calc(50%-0.25rem)] sm:w-28 sm:grow-0 sm:basis-auto"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">전체 상태</SelectItem>
            <SelectItem value="UPCOMING">예정</SelectItem>
            <SelectItem value="ACTIVE">진행중</SelectItem>
            <SelectItem value="ENDED">종료</SelectItem>
          </SelectContent>
        </Select>
        <Button type="button" variant="brand-soft" size="sm" className="ml-auto gap-1.5" onClick={() => openForm({ mode: 'create' })}>
          <Plus className="size-4" />
          예산 추가
        </Button>
      </div>

      <AsyncSection
        data={budgetsQuery.data && categoriesQuery.data ? filtered : undefined}
        isError={(!budgetsQuery.data && budgetsQuery.isError) || (!categoriesQuery.data && categoriesQuery.isError)}
        error={!budgetsQuery.data ? budgetsQuery.error : categoriesQuery.error}
        errorMessage="예산 목록을 불러오지 못했습니다."
        isEmpty={(rows) => rows.length === 0}
        empty={budgets.length === 0 ? '등록된 예산이 없습니다.' : '조건에 맞는 예산이 없습니다.'}
      >
        {() => (
        <>
          <ul className="m-0 list-none divide-y rounded-xl border border-border p-0" aria-label="예산 목록">
            {paged.map((budget) => {
              const path = getCategoryPath(categories, budget.categoryId)
              const categoryName = path[path.length - 1]?.name ?? '(삭제된 카테고리)'
              // 하위 카테고리 이름만 보이면 여러 부모 아래의 "기타"가 구분되지 않는다 — 상위 경로를 보조 글자로 붙인다
              const parentPath = path.slice(0, -1).map((c) => c.name).join(' › ')
              const status = budgetStatus(budget, today)
              return (
                <li key={budget.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <p className="min-w-0 truncate text-sm font-medium">
                        {parentPath && <span className="font-normal text-muted-foreground">{parentPath} › </span>}
                        {categoryName}
                      </p>
                      {/* 기본 필터가 진행중이라 진행중 배지는 생략 — 예외 상태만 표시 */}
                      {status === 'UPCOMING' && <Badge tone="info">예정</Badge>}
                      {status === 'ENDED' && <Badge tone="neutral">종료</Badge>}
                      <GroupSharedBadge groupId={budget.groupId} />
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-sm font-medium tabular-nums">{fmtKrw(budget.amount)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                      {/* 좁은 화면에서 날짜 중간이 끊기지 않게 날짜 단위로만 줄바꿈 */}
                      <span className="whitespace-nowrap">{budget.applyStartDate}</span>{' '}
                      <span className="whitespace-nowrap">~ {budget.applyEndDate ?? '무기한'}</span>
                    </p>
                    <ShareableRowActions
                      onEdit={() => openForm({ mode: 'edit', budget })}
                      onDuplicate={() => openForm({ mode: 'duplicate', budget })}
                      onShare={() => handleShare(budget.id)}
                      onUnshare={() => handleUnshare(budget.id)}
                      onDelete={() => deleteDialog.request(budget)}
                      canShare={canShare}
                      hasGroupId={!!budget.groupId}
                      sharePending={shareMutation.isPending}
                      unsharePending={unshareMutation.isPending}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
          <LoadMoreButton hasMore={filtered.length > visibleCount} onLoadMore={() => setVisibleCount((n) => n + PAGE_SIZE)} />
        </>
        )}
      </AsyncSection>

      <BudgetFormDialog type={type} target={formTarget} open={formOpen} onClose={() => setFormOpen(false)} />

      {deleteDialog.target && (
        <ConfirmDialog
          open
          onOpenChange={deleteDialog.onOpenChange}
          title="예산을 삭제하시겠습니까?"
          description="삭제한 예산은 복구할 수 없습니다."
          onConfirm={handleDelete}
          pending={deleteMutation.isPending}
        />
      )}
    </div>
  )
}
