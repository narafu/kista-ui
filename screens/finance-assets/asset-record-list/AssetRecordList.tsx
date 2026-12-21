'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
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
import { collectSubtreeIds } from '@domains/finance/lib/categoryTree'
import { compareAssetDetail, compareCategoryPath } from '@domains/finance/lib/assetSort'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { useDeleteManyAssetSnapshotsMutation, useRestoreManyAssetSnapshotsMutation, withFailureReason } from '@domains/finance/hooks/useFinanceMutations'
import type { FinanceCategory, MonthlyClosing } from '@domains/finance/model/types'
import { AssetRecordFilters, ALL_FILTER_VALUE } from './AssetRecordFilters'
import type { AssetFilterValue } from './AssetRecordFilters'
import { AssetRecordTable, AssetRecordMobileList, SORT_OPTIONS } from './AssetRecordRows'
import type { AssetRowContext, SortKey } from './AssetRecordRows'

interface Props {
  month: string
  // 카테고리 필터 경로 — 자산 요약의 카테고리 행 클릭과 공유하는 상태라 페이지(app)가 소유한다.
  categoryPath: string[]
  onCategoryPathChange: (path: string[]) => void
}

// 조회 전 useMemo 의존성 참조를 고정한다
const EMPTY_CATEGORIES: FinanceCategory[] = []
const EMPTY_CLOSINGS: MonthlyClosing[] = []

export function AssetRecordList({ month, categoryPath, onCategoryPathChange }: Props) {
  const { data, isLoading, isError } = $api.useQuery('get', '/api/finance/asset-snapshots', { params: { query: { month } } })
  const snapshots = useMemo(() => data?.items ?? [], [data])
  const categories = $api.useQuery('get', '/api/finance/categories', { params: { query: { type: 'ASSET' } } }).data?.items ?? EMPTY_CATEGORIES
  const monthlyClosings = $api.useQuery('get', '/api/finance/monthly-closings').data?.items ?? EMPTY_CLOSINGS
  const monthClosed = isMonthClosed(monthlyClosings, month)
  const closedMonthTitle = '기록 점검이 완료된 달입니다 · 기록 점검에서 완료를 해제하면 편집할 수 있습니다'
  const { meta, labelOf } = useMeta()
  // 한 건 삭제는 거래·카테고리처럼 $api + deleteWithUndo(서버 사유가 전역 토스트로 뜬다), 선택 삭제만 다건 hook
  const deleteMutation = $api.useMutation('delete', '/api/finance/asset-snapshots/{id}')
  const restoreMutation = $api.useMutation('post', '/api/finance/asset-snapshots/{id}/restore')
  const deleteManyMutation = useDeleteManyAssetSnapshotsMutation()
  const restoreManyMutation = useRestoreManyAssetSnapshotsMutation()
  const shareMutation = $api.useMutation('patch', '/api/finance/asset-snapshots/{id}/share')
  const unshareMutation = $api.useMutation('patch', '/api/finance/asset-snapshots/{id}/unshare')
  const canShare = useCanShareToGroup()

  function handleShare(id: string) {
    shareMutation.mutate({ params: { path: { id } } }, { onSuccess: () => toast.success('그룹에 공유했습니다') })
  }

  function handleUnshare(id: string) {
    unshareMutation.mutate({ params: { path: { id } } }, { onSuccess: () => toast.success('개인 소유로 되돌렸습니다') })
  }

  const [assetClass, setAssetClass] = useState<AssetFilterValue>(ALL_FILTER_VALUE)
  const [market, setMarket] = useState<AssetFilterValue>(ALL_FILTER_VALUE)
  const [memoQuery, setMemoQuery] = useState('')
  const { sortKey, sortDirection, handleSort } = useTableSort<SortKey>('category', 'asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // 계단식 필터가 중간 depth에서 멈추면 그 하위 카테고리 전부를 포함해 매칭한다.
  const categorySubtreeIds = useMemo(() => {
    if (categoryPath.length === 0) return null
    return new Set(collectSubtreeIds(categories, categoryPath[categoryPath.length - 1]))
  }, [categories, categoryPath])

  // 서버가 선택한 달의 기록 전량만 준다 — 카테고리·자산군·시장·메모 필터와 정렬은 그 전량 안의 즉시 반응이라 클라이언트가 한다.
  const filtered = useMemo(() => {
    const q = memoQuery.trim().toLowerCase()
    return snapshots.filter((snapshot) =>
      (categorySubtreeIds === null || categorySubtreeIds.has(snapshot.categoryId)) &&
      (assetClass === ALL_FILTER_VALUE || snapshot.assetClass === assetClass) &&
      (market === ALL_FILTER_VALUE || snapshot.market === market) &&
      (q === '' || (snapshot.memo?.toLowerCase().includes(q) ?? false)),
    )
  }, [snapshots, categorySubtreeIds, assetClass, market, memoQuery])

  const categoryIndex = useMemo(() => buildCategoryIndex({ ASSET: categories }), [categories])

  // 기본 정렬은 카테고리 헤더 asc = 공용 체인(카테고리 경로→소유자→기관→계좌명→전략→시장→자산군→금액 큰 순→메모→id, 일괄등록 투자 섹션과 동일).
  // 기준일·금액 헤더는 그 값으로 먼저 정렬하고 동점이면 체인 asc로 순서를 고정한다.
  const sorted = useMemo(() => {
    const chain = (a: (typeof filtered)[number], b: (typeof filtered)[number]) =>
      compareCategoryPath(categoryIndex.get(a.categoryId)?.path, categoryIndex.get(b.categoryId)?.path) ||
      compareAssetDetail(a, b, meta)
    // 값이 없는 행(null·빈 문자열)은 방향과 무관하게 맨 아래, 동점은 체인 asc로 고정한다.
    const valueOf = (s: (typeof filtered)[number]): string | number | null => {
      switch (sortKey) {
        case 'entryDate': return s.entryDate
        case 'amount': return s.amount
        case 'owner': return s.accountOwner || null
        case 'institution': return s.accountInstitution || null
        case 'accountName': return s.accountName || null
        case 'strategy': return s.strategy || null
        case 'market': return labelOf('markets', s.market) || null
        case 'assetClass': return labelOf('assetClasses', s.assetClass) || null
        case 'memo': return s.memo || null
        default: return null
      }
    }
    return [...filtered].sort((a, b) => {
      if (sortKey === 'category') return (sortDirection === 'asc' ? 1 : -1) * chain(a, b) || chain(a, b)
      const va = valueOf(a)
      const vb = valueOf(b)
      if (va === null || vb === null) return va === vb ? chain(a, b) : va === null ? 1 : -1
      const diff = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'ko')
      return (sortDirection === 'asc' ? diff : -diff) || chain(a, b)
    })
  }, [filtered, sortKey, sortDirection, categoryIndex, meta, labelOf])

  // 필터 변경은 결과 집합 자체를 바꾸므로 선택을 초기화한다(선택 유지 시 필터를 바꾼 뒤 화면에 없는
  // 레코드가 실수로 함께 삭제될 수 있다). 정렬은 같은 결과 집합 안에서의 보기 방식만 바꿀 뿐이라 선택을 유지한다.
  // 그 달이 마감되면(같은 화면의 기록 점검 완료·다른 그룹원의 마감) 체크박스가 잠기므로 남은 선택도 비운다 — 그대로 두면
  // "선택 삭제"가 눌리고 전부 409가 난다.
  useEffect(() => {
    // key 리마운트는 필터 상태까지 날려 의도와 다름, 1프레임 지연만 감수
    setSelectedIds(new Set())
  }, [month, categoryPath, assetClass, market, memoQuery, monthClosed])

  const visibleIds = useMemo(() => sorted.map((snapshot) => snapshot.id), [sorted])
  // 화면에 있는 행만 선택으로 센다 — 한 건 삭제·다른 탭의 변경으로 사라진 행이 선택에 남아도 세거나 지우지 않는다
  const selectedVisibleIds = useMemo(() => visibleIds.filter((id) => selectedIds.has(id)), [visibleIds, selectedIds])
  const allSelected = visibleIds.length > 0 && selectedVisibleIds.length === visibleIds.length
  const someSelected = selectedVisibleIds.length > 0

  function toggleRow(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id))
      } else {
        visibleIds.forEach((id) => next.add(id))
      }
      return next
    })
  }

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

        setSelectedIds((prev) => {
          const next = new Set(prev)
          succeededIds.forEach((id) => next.delete(id))
          return next
        })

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
    closedMonthTitle,
    canShare,
    sharePending: shareMutation.isPending,
    unsharePending: unshareMutation.isPending,
    deletePending: deleteMutation.isPending || deleteManyMutation.isPending,
    labelOf,
    onToggleRow: toggleRow,
    onShare: handleShare,
    onUnshare: handleUnshare,
    onDelete: deleteSnapshot,
  }

  if (isLoading) {
    return <LoadingRow />
  }
  if (isError && !data) {
    return <SectionError message="자산 기록을 불러오지 못했습니다." />
  }
  if (snapshots.length === 0) {
    return <EmptyState message="선택한 달에 자산 기록이 없습니다. 자산 등록 버튼으로 기록을 추가해보세요." />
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
          onCategoryPathChange={onCategoryPathChange}
          onAssetClassChange={setAssetClass}
          onMarketChange={setMarket}
          onMemoQueryChange={setMemoQuery}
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
