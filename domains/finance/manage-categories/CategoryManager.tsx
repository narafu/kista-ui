'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { $api } from '@shared/api/client'
import { SettingsSectionHeader } from '@domains/finance/ui/SettingsSectionHeader'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { deleteWithUndo } from '@shared/ui/undoableDelete'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { categoryTypeOptions } from '@domains/finance/lib/categoryTypeOptions'
import { collectSubtreeIds, sortCategoryTree } from '@domains/finance/lib/categoryTree'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { usePendingIds, useShareToggle } from '@domains/finance/hooks/useShareToggle'
import type { FinanceCategory, FinanceCategoryType } from '@domains/finance/model/types'
import { CategoryFormDialog } from './CategoryFormDialog'
import { CategoryRow } from './CategoryRow'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { Surface } from '@shared/ui/Surface'

// 다이얼로그가 여는 대상 — 수정할 카테고리, 또는 새로 만들 자리(parentId가 있으면 그 대분류 아래)
type FormTarget = { category: FinanceCategory } | { category: null; parentId?: string }

// 4타입(ASSET/INCOME/EXPENSE/SAVING) 카테고리 트리를 사용자가 직접 생성·수정·삭제하는 화면.
// 수입/지출/저축 탭 자체는 아직 미구현이지만 카테고리는 미리 만들어둘 수 있어야 해서 타입
// 세그먼트만 먼저 노출한다. 같은 목록을 유형으로 거르는 값 선택이라 탭(SegmentedTabs)이 아니라 SegmentedToggle.
export function CategoryManager() {
  const { meta } = useMeta()
  const [type, setTypeParam] = useUrlState<FinanceCategoryType>('catType', (raw) => (meta.financeCategoryTypes.some((t) => t.code === raw) ? (raw as FinanceCategoryType) : 'ASSET'))
  const { data, isError, error, isPending } = $api.useQuery('get', '/api/finance/categories', { params: { query: { type } } })
  const categories = data?.items
  const l1Categories = categories ? sortCategoryTree(categories) : []

  // AccountManager와 동일한 조건부 마운트 패턴 — 열 때마다 다이얼로그가 새로 마운트되므로
  // key 트릭 없이도 내부 useState(name 등)가 매번 초기화된다.
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null)
  // 펼친 대분류 id — 기본은 접어 두어 대분류만 훑어볼 수 있게 한다
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set())

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  const deleteMutation = $api.useMutation('delete', '/api/finance/categories/{id}')
  const deletingIds = usePendingIds('delete', '/api/finance/categories/{id}')
  const restoreMutation = $api.useMutation('post', '/api/finance/categories/{id}/restore')
  const canShare = useCanShareToGroup()
  const shareToggle = useShareToggle('categories')

  function handleDelete(category: FinanceCategory) {
    const childCount = collectSubtreeIds(l1Categories, category.id).length - 1
    const message = childCount > 0 ? `카테고리와 하위 ${childCount}개를 삭제했습니다` : '카테고리를 삭제했습니다'
    deleteWithUndo(deleteMutation, restoreMutation, { params: { path: { id: category.id } } }, message)
  }

  return (
    <Surface as="section" className="space-y-4">
      <SettingsSectionHeader
        title="카테고리"
        description="자산·수입·소비·저축 카테고리를 관리합니다."
        action={
          <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" onClick={() => setFormTarget({ category: null })}>
            <Plus className="size-3.5" />
            카테고리 추가
          </Button>
        }
      />

      <SegmentedToggle
        aria-label="카테고리 유형"
        options={categoryTypeOptions(meta.financeCategoryTypes)}
        value={type}
        onChange={(next) => setTypeParam(next === 'ASSET' ? null : next)}
        className="grid w-full grid-cols-4 sm:w-96"
        itemClassName="text-sm"
      />

      {isError && !categories ? (
        <SectionError frame="inset" message="카테고리를 불러오지 못했습니다." error={error} />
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
              onEdit={(target) => setFormTarget({ category: target })}
              onDelete={handleDelete}
              isDeletePending={(id) => deletingIds.has(id)}
              canShare={canShare}
              onToggleShare={(c) => shareToggle.toggle(c.id, !!c.groupId)}
              isSharePending={shareToggle.isPending}
              expanded={expandedIds.has(category.id)}
              onToggleExpand={() => toggleExpand(category.id)}
              onAddChild={() => setFormTarget({ category: null, parentId: category.id })}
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
          category={formTarget.category}
          initialParentPath={formTarget.category === null && formTarget.parentId ? [formTarget.parentId] : undefined}
          // 접힌 대분류 아래에 만들면 새 항목이 보이지 않는다 — 그 대분류를 펼친다
          onCreated={(rootId) => { if (rootId) setExpandedIds((prev) => new Set(prev).add(rootId)) }}
        />
      )}
    </Surface>
  )
}
