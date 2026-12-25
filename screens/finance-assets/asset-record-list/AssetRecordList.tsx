'use client'

import { useEffect, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { MobileSortControl } from '@shared/ui/MobileSortControl'
import { CsvExportLink, csvExportHref } from '@shared/ui/CsvExportLink'
import { deleteWithUndo, toastUndoableDelete } from '@shared/ui/undoableDelete'
import { useTableSort } from '@shared/lib/hooks/use-table-sort'
import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { buildCategoryIndex } from '@domains/finance/lib/categoryIndex'
import { collectSubtreeIds, existingCategoryPath } from '@domains/finance/lib/categoryTree'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { usePendingIds, useShareToggle } from '@domains/finance/hooks/useShareToggle'
import { useDeleteManyAssetSnapshotsMutation, useRestoreManyAssetSnapshotsMutation, withFailureReason } from '@domains/finance/hooks/useFinanceMutations'
import type { AssetFilters } from '@domains/finance/ui/AssetFilterProvider'
import type { FinanceCategory, MonthlyClosing } from '@domains/finance/model/types'
import { AssetRecordFilters, ALL_FILTER_VALUE } from './AssetRecordFilters'
import { AssetRecordTable, AssetRecordMobileList, SORT_OPTIONS } from './AssetRecordRows'
import type { AssetRowContext, SortKey } from './AssetRecordRows'
import { filterAssetRecords, sortAssetRecords } from './assetRecordView'
import { useRowSelection } from './useRowSelection'

interface Props {
  month: string
  // 자산 요약의 카테고리 행 클릭과 공유하고 수정·복제 화면을 다녀와도 남도록 가계부 레이아웃의 Provider가 소유한다
  filters: AssetFilters
  onFiltersChange: (patch: Partial<AssetFilters>) => void
}

// 조회 전 useMemo 의존성 참조를 고정한다
const EMPTY_CATEGORIES: FinanceCategory[] = []
const EMPTY_CLOSINGS: MonthlyClosing[] = []

export function AssetRecordList({ month, filters, onFiltersChange }: Props) {
  const { assetClass, market, memoQuery } = filters
  const { data, isLoading, isError, error } = $api.useQuery('get', '/api/finance/asset-snapshots', { params: { query: { month } } })
  const snapshots = useMemo(() => data?.items ?? [], [data])
  const categories = $api.useQuery('get', '/api/finance/categories', { params: { query: { type: 'ASSET' } } }).data?.items ?? EMPTY_CATEGORIES
  // 필터를 건 뒤 지워진 카테고리는 빼고 남은 상위까지만 거른다(목록을 받기 전에는 그대로 둔다)
  const categoryPath = useMemo(() => existingCategoryPath(categories, filters.categoryPath), [categories, filters.categoryPath])
  const monthlyClosings = $api.useQuery('get', '/api/finance/monthly-closings').data?.items ?? EMPTY_CLOSINGS
  const monthClosed = isMonthClosed(monthlyClosings, month)
  const { meta, labelOf } = useMeta()
  // 한 건 삭제는 거래·카테고리처럼 $api + deleteWithUndo(서버 사유가 전역 토스트로 뜬다), 선택 삭제만 다건 hook
  const deleteMutation = $api.useMutation('delete', '/api/finance/asset-snapshots/{id}')
  const deletingIds = usePendingIds('delete', '/api/finance/asset-snapshots/{id}')
  const restoreMutation = $api.useMutation('post', '/api/finance/asset-snapshots/{id}/restore')
  const deleteManyMutation = useDeleteManyAssetSnapshotsMutation()
  const restoreManyMutation = useRestoreManyAssetSnapshotsMutation()
  const shareToggle = useShareToggle('asset-snapshots')
  const canShare = useCanShareToGroup()

  const { sortKey, sortDirection, handleSort } = useTableSort<SortKey>('category', 'asc')

  // 계단식 필터가 중간 depth에서 멈추면 그 하위 카테고리 전부를 포함해 매칭한다.
  const categorySubtreeIds = useMemo(() => {
    if (categoryPath.length === 0) return null
    return new Set(collectSubtreeIds(categories, categoryPath[categoryPath.length - 1]))
  }, [categories, categoryPath])

  const categoryIndex = useMemo(() => buildCategoryIndex({ ASSET: categories }), [categories])
  const sorted = useMemo(
    () => sortAssetRecords(
      filterAssetRecords(snapshots, { categorySubtreeIds, assetClass, market, memoQuery }),
      { sortKey, sortDirection, categoryIndex, meta, labelOf },
    ),
    [snapshots, categorySubtreeIds, assetClass, market, memoQuery, sortKey, sortDirection, categoryIndex, meta, labelOf],
  )

  const visibleIds = useMemo(() => sorted.map((snapshot) => snapshot.id), [sorted])
  const { selectedIds, selectedVisibleIds, allSelected, someSelected, toggle, toggleAll, deselect, clear } = useRowSelection(visibleIds)

  // 필터 변경은 결과 집합 자체를 바꾸므로 선택을 초기화한다(선택 유지 시 필터를 바꾼 뒤 화면에 없는
  // 레코드가 실수로 함께 삭제될 수 있다). 정렬은 같은 결과 집합 안에서의 보기 방식만 바꿀 뿐이라 선택을 유지한다.
  // 그 달이 마감되면(같은 화면의 기록 점검 완료·다른 그룹원의 마감) 체크박스가 잠기므로 남은 선택도 비운다 — 그대로 두면
  // "선택 삭제"가 눌리고 전부 409가 난다.
  useEffect(() => {
    // key 리마운트는 필터 상태까지 날려 의도와 다름, 1프레임 지연만 감수
    clear()
  }, [clear, month, categoryPath, assetClass, market, memoQuery, monthClosed])

  // 하나라도 되돌리지 못하면 reject — "삭제를 되돌렸습니다"는 전부 복구됐을 때만 뜬다(첫 실패 사유는 전역 토스트)
  const restoreAll = (ids: string[]) => restoreManyMutation.mutateAsync(ids)

  function deleteSnapshot(id: string) {
    deleteWithUndo(deleteMutation, restoreMutation, { params: { path: { id } } }, '자산 기록을 삭제했습니다')
  }

  function deleteSnapshots(ids: string[]) {
    deleteManyMutation.mutate(ids, {
      onSuccess: ({ succeededIds, failedCount, failureReason }) => {
        // 전체 실패 시 succeededIds가 비어있고, 이 경우 에러 toast는 useDeleteManyAssetSnapshotsMutation이 이미 띄운다
        if (succeededIds.length === 0) return

        deselect(succeededIds)

        // 부분 실패도 지운 건은 되돌릴 수 있어야 한다(확인 없이 지웠고 휴지통 화면이 없다) — 실행 취소는 지운 건만 복구한다
        const restore = () => restoreAll(succeededIds)
        if (failedCount === 0) {
          toastUndoableDelete(succeededIds.length > 1 ? `자산 기록 ${succeededIds.length}건을 삭제했습니다` : '자산 기록을 삭제했습니다', restore)
        } else {
          toastUndoableDelete(withFailureReason(`${succeededIds.length}건 삭제, ${failedCount}건 실패`, failureReason), restore, 'warning')
        }
      },
    })
  }

  const rowCtx: AssetRowContext = {
    selectedIds,
    monthClosed,
    canShare,
    isSharePending: shareToggle.isPending,
    // 선택 삭제 중엔 모든 행의 삭제를 막는다(선택에 든 행일 수 있다)
    isDeletePending: (id) => deleteManyMutation.isPending || deletingIds.has(id),
    labelOf,
    onToggleRow: toggle,
    onToggleShare: (snapshot) => shareToggle.toggle(snapshot.id, !!snapshot.groupId),
    onDelete: deleteSnapshot,
  }

  if (isLoading) {
    return <LoadingRow />
  }
  if (isError && !data) {
    return <SectionError message="자산 기록을 불러오지 못했습니다." error={error} />
  }
  if (snapshots.length === 0) {
    return <EmptyState message="선택한 달에 자산 기록이 없습니다. 자산 기록 등록 버튼으로 기록을 추가해보세요." />
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <AssetRecordFilters
          categoryTree={categories}
          categoryPath={categoryPath}
          assetClass={assetClass}
          market={market}
          memoQuery={memoQuery}
          assetClasses={meta.assetClasses}
          markets={meta.markets}
          onCategoryPathChange={(path) => onFiltersChange({ categoryPath: path })}
          onAssetClassChange={(value) => onFiltersChange({ assetClass: value })}
          onMarketChange={(value) => onFiltersChange({ market: value })}
          onMemoQueryChange={(value) => onFiltersChange({ memoQuery: value })}
        />
        <div className="flex items-start gap-2">
          {sorted.length > 0 && <MobileSortControl options={SORT_OPTIONS} activeKey={sortKey} direction={sortDirection} onSort={handleSort} />}
          <div className="ml-auto">
            <CsvExportLink
              href={csvExportHref('/api/finance/asset-snapshots/export', { month, categoryId: categoryPath.at(-1), assetClass: assetClass === ALL_FILTER_VALUE ? undefined : assetClass, market: market === ALL_FILTER_VALUE ? undefined : market, memo: memoQuery.trim() })}
            />
          </div>
        </div>
      </div>

      {selectedVisibleIds.length > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-4 py-2.5">
          <span className="text-sm font-medium">{selectedVisibleIds.length}건 선택됨</span>
          <Button type="button" variant="destructive" size="sm" disabled={monthClosed || deleteManyMutation.isPending} onClick={() => deleteSnapshots(selectedVisibleIds)}>
            선택 삭제
          </Button>
        </div>
      )}

      {sorted.length === 0 ? (
        <EmptyState variant="text" message="조건에 맞는 자산 기록이 없습니다." />
      ) : (
        <>
          <AssetRecordTable
            rows={sorted}
            row={rowCtx}
            sortKey={sortKey}
            sortDirection={sortDirection}
            onSort={handleSort}
            allSelected={allSelected}
            someSelected={someSelected}
            onToggleAll={toggleAll}
          />
          <AssetRecordMobileList rows={sorted} row={rowCtx} />
        </>
      )}
    </div>
  )
}
