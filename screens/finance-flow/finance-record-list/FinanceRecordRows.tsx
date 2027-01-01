'use client'

import { ShareableRowActions } from '@domains/finance/ui/ShareableRowActions'
import { GroupSharedBadge } from '@domains/finance/ui/GroupSharedBadge'
import { MONTH_CLOSED_TITLE } from '@domains/finance/ui/monthClosedTitle'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { SortableHeadCell } from '@shared/ui/SortableHeadCell'
import { Amount } from '@shared/ui/Amount'
import { cn } from '@shared/lib/utils'
import { fmtDate } from '@shared/lib/format/date'
import { flowCategoryColor } from '@domains/finance/lib/colors'
import { DELETED_CATEGORY_LABEL, type CategoryIndex } from '@domains/finance/lib/categoryIndex'
import type { FinanceTransaction } from '@domains/finance/model/types'

export type SortKey = 'transactionDate' | 'category' | 'amount' | 'memo'

/** 모바일 정렬 컨트롤 옵션 — 데스크탑 표 헤더 문구와 같다. */
export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'transactionDate', label: '날짜' },
  { key: 'category', label: '카테고리' },
  { key: 'amount', label: '금액' },
  { key: 'memo', label: '메모' },
]

/** 행 단위 렌더에 필요한 공통 상태·핸들러. */
export interface TransactionRowContext {
  // 카테고리 이름·색 — 거래 응답에는 카테고리 id만 있다
  index: CategoryIndex
  orderedRootIds: string[]
  canShare: boolean
  // 기록 점검이 완료된 달인가 — 연간 보기는 여러 달이 섞여 행마다 판정한다
  isClosed: (date: string) => boolean
  // 행별 진행 상태 — 한 행의 요청이 다른 행 버튼을 막지 않는다
  isSharePending: (id: string) => boolean
  isDeletePending: (id: string) => boolean
  onEdit: (transaction: FinanceTransaction) => void
  onDuplicate: (transaction: FinanceTransaction) => void
  onToggleShare: (transaction: FinanceTransaction) => void
  onDelete: (id: string) => void
}

interface RowProps {
  transaction: FinanceTransaction
  row: TransactionRowContext
}

function categoryNameOf({ transaction, row }: RowProps): string {
  return row.index.get(transaction.categoryId)?.name ?? DELETED_CATEGORY_LABEL
}

function CategoryDot({ transaction, row }: RowProps) {
  const rootId = row.index.get(transaction.categoryId)?.rootId ?? ''
  return <span className="inline-block size-2 rounded-full" style={{ backgroundColor: flowCategoryColor(row.orderedRootIds, rootId) }} />
}

function RowActions({ transaction, row }: RowProps) {
  const closed = row.isClosed(transaction.transactionDate)
  return (
    <ShareableRowActions
      // 카테고리에 메모를 더해 같은 카테고리 행끼리 구분한다("식비 점심 식대")
      itemLabel={[categoryNameOf({ transaction, row }), transaction.memo].filter(Boolean).join(' ')}
      onEdit={() => row.onEdit(transaction)}
      onDuplicate={() => row.onDuplicate(transaction)}
      onToggleShare={() => row.onToggleShare(transaction)}
      onDelete={() => row.onDelete(transaction.id)}
      deletePending={row.isDeletePending(transaction.id)}
      canShare={row.canShare}
      hasGroupId={!!transaction.groupId}
      sharePending={row.isSharePending(transaction.id)}
      locked={closed}
      lockShare={closed}
      lockTitle={MONTH_CLOSED_TITLE}
    />
  )
}

function DesktopRow({ transaction, row }: RowProps) {
  return (
    <tr className="border-t hover:bg-muted/30 transition-colors">
      <TableDataCell className="text-muted-foreground whitespace-nowrap">{fmtDate(transaction.transactionDate)}</TableDataCell>
      <TableDataCell>
        <span className="inline-flex items-center gap-1.5">
          <CategoryDot transaction={transaction} row={row} />
          {categoryNameOf({ transaction, row })}
          <GroupSharedBadge groupId={transaction.groupId} />
        </span>
      </TableDataCell>
      <TableDataCell className="tabular-nums whitespace-nowrap"><Amount value={transaction.amount} currency="KRW" /></TableDataCell>
      <TableDataCell className={cn(!transaction.memo && 'text-muted-foreground')}>{transaction.memo ?? '-'}</TableDataCell>
      <TableDataCell>
        <div className="flex items-center justify-center">
          <RowActions transaction={transaction} row={row} />
        </div>
      </TableDataCell>
    </tr>
  )
}

interface TableProps {
  rows: FinanceTransaction[]
  row: TransactionRowContext
  sortKey: SortKey
  sortDirection: 'asc' | 'desc'
  onSort: (key: SortKey) => void
}

export function FinanceRecordTable({ rows, row, sortKey, sortDirection, onSort }: TableProps) {
  return (
    <div className="hidden overflow-x-auto lg:block rounded-xl border border-border scroll-cue-x" role="region" aria-label="거래내역 표" tabIndex={0}>
      <table className={cn('w-full min-w-[720px] text-sm', evenColumnsClass(4))} aria-label="거래내역">
        <thead className="bg-muted/50">
          <tr>
            <SortableHeadCell sortKey="transactionDate" activeKey={sortKey} direction={sortDirection} onSort={onSort}>날짜</SortableHeadCell>
            <SortableHeadCell sortKey="category" activeKey={sortKey} direction={sortDirection} onSort={onSort}>카테고리</SortableHeadCell>
            <SortableHeadCell numeric sortKey="amount" activeKey={sortKey} direction={sortDirection} onSort={onSort}>금액</SortableHeadCell>
            <SortableHeadCell sortKey="memo" activeKey={sortKey} direction={sortDirection} onSort={onSort}>메모</SortableHeadCell>
            <TableHeadCell className="w-px whitespace-nowrap">작업</TableHeadCell>
          </tr>
        </thead>
        <tbody>
          {rows.map((transaction) => (
            <DesktopRow key={transaction.id} transaction={transaction} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MobileItem({ transaction, row }: RowProps) {
  return (
    <li className="px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-1.5">
            <CategoryDot transaction={transaction} row={row} />
            <span className="truncate text-sm font-medium">{categoryNameOf({ transaction, row })}</span>
            <GroupSharedBadge groupId={transaction.groupId} />
            <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(transaction.transactionDate)}</span>
          </div>
        </div>
        <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums"><Amount value={transaction.amount} currency="KRW" /></span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{transaction.memo ?? '-'}</p>
        <RowActions transaction={transaction} row={row} />
      </div>
    </li>
  )
}

export function FinanceRecordMobileList({ rows, row }: { rows: FinanceTransaction[]; row: TransactionRowContext }) {
  return (
    <ul className="m-0 list-none divide-y rounded-xl border border-border p-0 lg:hidden" aria-label="거래내역">
      {rows.map((transaction) => (
        <MobileItem key={transaction.id} transaction={transaction} row={row} />
      ))}
    </ul>
  )
}
