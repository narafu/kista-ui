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
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { collectSubtreeIds, sortCategoryTree } from '@domains/finance/lib/categoryTree'
import type { FinanceCategory, FinanceCategoryType } from '@domains/finance/model/types'
import { CategoryRow } from './CategoryRow'
import { DeleteCategoryDialog } from './DeleteCategoryDialog'
import { CategoryFormDialog } from './CategoryFormDialog'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'

// 관리자 전용 시스템(공통) 카테고리 CRUD — CategoryManager와 거의 동일한 구조이되
// /api/admin/finance/categories를 소비하고,
// CategoryRow에 lockSystemCategories={false}를 넘겨 시스템 카테고리도 수정·삭제할 수 있게 한다.
export function SystemCategoryManager() {
  const { meta } = useMeta()
  const [type, setType] = useState<FinanceCategoryType>('ASSET')
  const { data, isPending, isError } = $api.useQuery('get', '/api/admin/finance/categories', { params: { query: { type } } })
  const categories = data?.items
  const l1Categories = categories ? sortCategoryTree(categories) : []

  const [formTarget, setFormTarget] = useState<FinanceCategory | 'new' | null>(null)
  const deleteDialog = useConfirmDialog<FinanceCategory>()

  const deleteMutation = $api.useMutation('delete', '/api/admin/finance/categories/{id}')

  function handleDelete() {
    if (!deleteDialog.target) return
    deleteMutation.mutate({ params: { path: { id: deleteDialog.target.id } } }, {
      onSuccess: () => {
        toast.success('카테고리를 삭제했습니다')
        deleteDialog.close()
      },
    })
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
              lockSystemCategories={false}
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
          system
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
