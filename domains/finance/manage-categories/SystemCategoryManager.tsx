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
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { categoryTypeOptions } from '@domains/finance/lib/categoryTypeOptions'
import { collectSubtreeIds, sortCategoryTree } from '@domains/finance/lib/categoryTree'
import type { FinanceCategory, FinanceCategoryType } from '@domains/finance/model/types'
import { CategoryRow } from './CategoryRow'
import { CategoryFormDialog } from './CategoryFormDialog'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'

// 관리자 전용 시스템(공통) 카테고리 CRUD — CategoryManager와 거의 동일한 구조이되
// /api/admin/finance/categories를 소비하고,
// CategoryRow에 lockSystemCategories={false}를 넘겨 시스템 카테고리도 수정·삭제할 수 있게 한다.
export function SystemCategoryManager() {
  const { meta } = useMeta()
  const [type, setTypeParam] = useUrlState<FinanceCategoryType>('catType', (raw) => (meta.financeCategoryTypes.some((t) => t.code === raw) ? (raw as FinanceCategoryType) : 'ASSET'))
  const { data, isPending, isError, error } = $api.useQuery('get', '/api/admin/finance/categories', { params: { query: { type } } })
  const categories = data?.items
  const l1Categories = categories ? sortCategoryTree(categories) : []

  const [formTarget, setFormTarget] = useState<FinanceCategory | 'new' | null>(null)
  const deleteDialog = useConfirmDialog<FinanceCategory>()

  const deleteMutation = $api.useMutation('delete', '/api/admin/finance/categories/{id}')

  return (
    <div className="space-y-4">
      <SegmentedToggle
        aria-label="카테고리 유형"
        options={categoryTypeOptions(meta.financeCategoryTypes)}
        value={type}
        onChange={(next) => setTypeParam(next === 'ASSET' ? null : next)}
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
        <SectionError message="카테고리를 불러오지 못했습니다." error={error} />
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
          onOpenChange={deleteDialog.onOpenChange}
          category={deleteDialog.target}
          subtreeCount={collectSubtreeIds(l1Categories, deleteDialog.target.id).length}
          mutation={deleteMutation}
        />
      )}
    </div>
  )
}

interface DeleteCategoryDialogProps {
  onOpenChange: (open: boolean) => void
  category: FinanceCategory
  /** collectSubtreeIds 결과 길이(자기 자신 포함) — 하위 카테고리 개수 안내에 사용 */
  subtreeCount: number
  mutation: ConfirmMutation<{ params: { path: { id: string } } }>
}

// 진행 표시와 성공 후 닫기는 ConfirmDialog mutation 모드가 맡는다
function DeleteCategoryDialog({ onOpenChange, category, subtreeCount, mutation }: DeleteCategoryDialogProps) {
  const childCount = Math.max(subtreeCount - 1, 0)

  return (
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title={`${category.name} 카테고리를 삭제하시겠습니까?`}
      description={`${childCount > 0 ? `하위 ${childCount}개 카테고리가 함께 삭제됩니다. ` : ''}이 카테고리를 사용한 과거 기록은 유지됩니다.`}
      mutation={mutation}
      variables={{ params: { path: { id: category.id } } }}
      onSuccess={() => toast.success('카테고리를 삭제했습니다')}
    />
  )
}
