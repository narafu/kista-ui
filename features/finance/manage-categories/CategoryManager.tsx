'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { $api } from '@shared/api/client'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { useConfirmDialog } from '@shared/lib/hooks/use-confirm-dialog'
import { useMeta } from '@entities/meta'
import {
  collectSubtreeIds,
  sortCategoryTree,
  useCanShareToGroup,
} from '@entities/finance'
import type { FinanceCategory, FinanceCategoryType } from '@entities/finance'
import { CategoryFormDialog } from './CategoryFormDialog'
import { CategoryRow } from './CategoryRow'
import { DeleteCategoryDialog } from './DeleteCategoryDialog'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'

// 4타입(ASSET/INCOME/EXPENSE/SAVING) 카테고리 트리를 사용자가 직접 생성·수정·삭제하는 화면.
// 수입/지출/저축 탭 자체는 아직 미구현이지만 카테고리는 미리 만들어둘 수 있어야 해서 타입
// 세그먼트만 먼저 노출한다. 같은 목록을 유형으로 거르는 값 선택이라 탭(SegmentedTabs)이 아니라 SegmentedToggle.
export function CategoryManager() {
  const { meta } = useMeta()
  const [type, setType] = useState<FinanceCategoryType>('ASSET')
  const { data, isError, isPending } = $api.useQuery('get', '/api/finance/categories', { params: { query: { type } } })
  const categories = data?.items
  const l1Categories = categories ? sortCategoryTree(categories) : []

  // AccountManager와 동일한 조건부 마운트 패턴 — 열 때마다 다이얼로그가 새로 마운트되므로
  // key 트릭 없이도 내부 useState(name 등)가 매번 초기화된다.
  const [formTarget, setFormTarget] = useState<FinanceCategory | 'new' | null>(null)
  const deleteDialog = useConfirmDialog<FinanceCategory>()

  const deleteMutation = $api.useMutation('delete', '/api/finance/categories/{id}')
  const canShare = useCanShareToGroup()
  const shareMutation = $api.useMutation('patch', '/api/finance/categories/{id}/share')
  const unshareMutation = $api.useMutation('patch', '/api/finance/categories/{id}/unshare')

  function handleDelete() {
    if (!deleteDialog.target) return
    deleteMutation.mutate({ params: { path: { id: deleteDialog.target.id } } }, {
      onSuccess: () => {
        toast.success('카테고리를 삭제했습니다')
        deleteDialog.close()
      },
    })
  }

  function handleShare(category: FinanceCategory) {
    shareMutation.mutate({ params: { path: { id: category.id } } }, { onSuccess: () => toast.success('그룹에 공유했습니다') })
  }

  function handleUnshare(category: FinanceCategory) {
    unshareMutation.mutate({ params: { path: { id: category.id } } }, { onSuccess: () => toast.success('개인 소유로 되돌렸습니다') })
  }

  return (
    <div className="space-y-4">
      <SegmentedToggle
        aria-label="카테고리 유형"
        options={meta.financeCategoryTypes.map((t) => ({ value: t.code as FinanceCategoryType, label: t.label }))}
        value={type}
        onChange={setType}
        className="grid w-full grid-cols-4 sm:w-96"
        itemClassName="text-sm"
      />

      <div className="flex justify-end">
        <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" onClick={() => setFormTarget('new')}>
          <Plus className="size-3.5" />
          카테고리 추가
        </Button>
      </div>

      {isError && !categories ? (
        <SectionError message="카테고리를 불러오지 못했습니다." />
      ) : isPending ? (
        <LoadingRow />
      ) : l1Categories.length === 0 ? (
        <EmptyState variant="text" message="등록된 카테고리가 없습니다." />
      ) : (
        <ul className="m-0 list-none rounded-xl border border-border p-0">
          {l1Categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              depth={0}
              onEdit={setFormTarget}
              onDelete={deleteDialog.request}
              canShare={canShare}
              onShare={handleShare}
              onUnshare={handleUnshare}
              shareMutationPending={shareMutation.isPending}
              unshareMutationPending={unshareMutation.isPending}
            />
          ))}
        </ul>
      )}

      {formTarget && (
        <CategoryFormDialog
          open
          onClose={() => setFormTarget(null)}
          type={type}
          l1Categories={l1Categories}
          category={formTarget === 'new' ? null : formTarget}
        />
      )}

      {deleteDialog.target && (
        <DeleteCategoryDialog
          open
          onOpenChange={deleteDialog.onOpenChange}
          categoryName={deleteDialog.target.name}
          subtreeCount={collectSubtreeIds(l1Categories, deleteDialog.target.id).length}
          onConfirm={handleDelete}
          isPending={deleteMutation.isPending}
        />
      )}
    </div>
  )
}
