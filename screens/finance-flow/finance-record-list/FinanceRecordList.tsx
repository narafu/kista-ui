'use client'

import { useMemo } from 'react'
import { Input } from '@/components/ui/input'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionError } from '@shared/ui/SectionError'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { CascadingCategorySelect } from '@domains/finance/ui/CascadingCategorySelect'
import { MobileSortControl } from '@shared/ui/MobileSortControl'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { CsvExportLink, csvExportHref } from '@shared/ui/CsvExportLink'
import { deleteWithUndo } from '@shared/ui/undoableDelete'
import { $api } from '@shared/api/client'
import { useConfirmDialog } from '@shared/lib/hooks/use-confirm-dialog'
import { useDebouncedValue } from '@shared/lib/hooks/use-debounced-value'
import { useTableSort } from '@shared/lib/hooks/use-table-sort'
import { getCascadeLevels, sortCategoryTree } from '@domains/finance/lib/categoryTree'
import { isMonthClosed } from '@domains/finance/lib/aggregate'
import { periodRange } from '@domains/finance/lib/period'
import { useFinanceTransactionsInfiniteQuery } from '@domains/finance/hooks/useFinanceTransactionsInfiniteQuery'
import { useCanShareToGroup } from '@domains/finance/hooks/useFinanceQueries'
import { usePendingIds, useShareToggle } from '@domains/finance/hooks/useShareToggle'
import type { CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FinanceCategory, FinanceCategoryType, FinanceTransaction } from '@domains/finance/model/types'
import type { Period } from '@domains/finance/lib/period'
import { LazyTransactionFormDialog } from '@domains/finance/save-transaction/LazyTransactionFormDialog'
import { FinanceRecordMobileList, FinanceRecordTable, SORT_OPTIONS } from './FinanceRecordRows'
import type { SortKey, TransactionRowContext } from './FinanceRecordRows'

interface Props {
  type: FinanceCategoryType
  categoryTree: FinanceCategory[]
  index: CategoryIndex
  period: Period
  // 카테고리 트리 로딩·실패(+자동 월 보정 대기) — 거래 목록의 로딩·실패는 이 컴포넌트가 직접 조회해 판정한다.
  isLoading: boolean
  isError: boolean
  error?: unknown
  // useFinanceFlowData.ts가 한 번만 계산해 내려주는 "오늘" — 카드마다 todayKst()를 각자 호출하지 않는다.
  today: string
  // 카테고리 필터 경로 — 예산 대비 카드의 행 클릭으로도 바뀌어 FlowPageView(app)가 소유한다.
  categoryPath: string[]
  onCategoryPathChange: (path: string[]) => void
  // 메모 검색어 — 예산 행을 누르면 비워야 해서 같은 부모가 소유한다.
  memoQuery: string
  onMemoQueryChange: (query: string) => void
}

export function FinanceRecordList({ type, categoryTree, index, period, isLoading, isError, error, today, categoryPath, onCategoryPathChange, memoQuery, onMemoQueryChange }: Props) {
  const deleteMutation = $api.useMutation('delete', '/api/finance/transactions/{id}')
  const deletingIds = usePendingIds('delete', '/api/finance/transactions/{id}')
  const restoreMutation = $api.useMutation('post', '/api/finance/transactions/{id}/restore')
  const shareToggle = useShareToggle('transactions')
  const canShare = useCanShareToGroup()
  const { data: monthlyClosingsData } = $api.useQuery('get', '/api/finance/monthly-closings')
  const monthlyClosings = monthlyClosingsData?.items ?? []
  // 기록 점검이 완료된 달의 거래는 서버가 등록·수정·삭제·공유를 전면 차단한다 — 행 작업 버튼을 미리 잠근다.
  const isClosed = (date: string) => isMonthClosed(monthlyClosings, date.slice(0, 7))

  const { sortKey, sortDirection, handleSort } = useTableSort<SortKey>('transactionDate')

  const editDialog = useConfirmDialog<FinanceTransaction>()
  const duplicateDialog = useConfirmDialog<FinanceTransaction>()

  const orderedRootIds = useMemo(() => sortCategoryTree(categoryTree).map((c) => c.id), [categoryTree])

  const { from, to } = periodRange(period, today)
  const trimmedMemo = memoQuery.trim()
  // 필터·정렬은 전부 서버 파라미터다(카테고리는 서버가 하위 트리까지 포함). 메모는 타이핑마다 재조회하지 않게 디바운스하되,
  // 비울 때는 바로 반영한다 — 기다리면 새 카테고리에 이전 메모가 걸린 조회가 한 번 더 나가고 빈 결과가 비친다.
  const memo = useDebouncedValue(trimmedMemo, trimmedMemo === '' ? 0 : 300)
  const categoryId = categoryPath.at(-1)
  // 목록 조회와 CSV 내보내기가 같은 조건을 쓰도록 한 객체로 둔다
  const listQuery = { from, to, type, categoryId, memo: memo || undefined, sort: `${sortKey},${sortDirection}` }
  const {
    transactions,
    isLoading: isTransactionsLoading,
    isError: isTransactionsError,
    error: transactionsError,
    isPlaceholderData,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = useFinanceTransactionsInfiniteQuery(listQuery, { enabled: !isLoading && !isError })

  const cascadeLevels = useMemo(() => getCascadeLevels(categoryTree, categoryPath), [categoryTree, categoryPath])

  // 필터 입력창이 타이핑 중 사라지면 포커스를 잃으므로, 필터가 하나라도 걸려 있거나 걸리는 중이면 빈 결과에도 필터 UI를 유지한다.
  const hasFilter = categoryPath.length > 0 || memo !== '' || trimmedMemo !== '' || isPlaceholderData

  function handleDelete(id: string) {
    deleteWithUndo(deleteMutation, restoreMutation, { params: { path: { id } } }, '거래내역을 삭제했습니다')
  }

  const rowCtx: TransactionRowContext = {
    index,
    orderedRootIds,
    canShare,
    isClosed,
    isSharePending: shareToggle.isPending,
    isDeletePending: (id) => deletingIds.has(id),
    onEdit: editDialog.request,
    onDuplicate: duplicateDialog.request,
    onToggleShare: (transaction) => shareToggle.toggle(transaction.id, !!transaction.groupId),
    onDelete: handleDelete,
  }

  if (isLoading || isTransactionsLoading) {
    return <LoadingRow />
  }
  if (isError || isTransactionsError) {
    return <SectionError message="거래내역을 불러오지 못했습니다." error={isError ? error : transactionsError} />
  }

  return (
    <div className="space-y-4">
      {transactions.length === 0 && !hasFilter ? (
        <EmptyState message="이 기간에 등록된 거래내역이 없습니다. 거래내역 등록 버튼으로 내역을 추가해보세요." />
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">
              <CascadingCategorySelect size="compact" levels={cascadeLevels} path={categoryPath} onPathChange={onCategoryPathChange} className="w-full lg:w-36" />
              <Input
                size="compact"
                type="search"
                value={memoQuery}
                onChange={(e) => onMemoQueryChange(e.target.value)}
                placeholder="메모 검색"
                aria-label="메모 검색"
                className="w-full lg:w-48"
              />
            </div>
            <div className="flex items-start gap-2">
              {transactions.length > 0 && <MobileSortControl options={SORT_OPTIONS} activeKey={sortKey} direction={sortDirection} onSort={handleSort} />}
              <div className="ml-auto">
                <CsvExportLink href={csvExportHref('/api/finance/transactions/export', listQuery)} />
              </div>
            </div>
          </div>

          {transactions.length === 0 ? (
            <EmptyState variant="text" message="조건에 맞는 거래내역이 없습니다." />
          ) : (
            <div className="space-y-4" aria-busy={isPlaceholderData || undefined}>
              <FinanceRecordTable rows={transactions} row={rowCtx} sortKey={sortKey} sortDirection={sortDirection} onSort={handleSort} />
              <FinanceRecordMobileList rows={transactions} row={rowCtx} />
              <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
            </div>
          )}
        </>
      )}

      {editDialog.target && (
        <LazyTransactionFormDialog
          open
          onClose={editDialog.close}
          type={type}
          initial={editDialog.target}
        />
      )}

      {duplicateDialog.target && (
        <LazyTransactionFormDialog
          open
          onClose={duplicateDialog.close}
          type={type}
          duplicateFrom={duplicateDialog.target}
        />
      )}
    </div>
  )
}
