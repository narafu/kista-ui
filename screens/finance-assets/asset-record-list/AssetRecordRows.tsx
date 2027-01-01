'use client'

import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@shared/ui/Badge'
import { ShareableRowActions } from '@domains/finance/ui/ShareableRowActions'
import { MONTH_CLOSED_TITLE } from '@domains/finance/ui/monthClosedTitle'
import { GroupSharedBadge } from '@domains/finance/ui/GroupSharedBadge'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { SortableHeadCell } from '@shared/ui/SortableHeadCell'
import { cn } from '@shared/lib/utils'
import { fmtDate } from '@shared/lib/format/date'
import { Amount } from '@shared/ui/Amount'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { assetCategoryBadgeTone } from '@domains/finance/lib/colors'
import type { AssetSnapshot } from '@domains/finance/model/types'

export type SortKey = 'entryDate' | 'category' | 'owner' | 'institution' | 'accountName' | 'strategy' | 'market' | 'assetClass' | 'amount' | 'memo'

/** 모바일 정렬 컨트롤 옵션 — 데스크탑 표 헤더 문구와 같다. */
export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'entryDate', label: '기준일' },
  { key: 'category', label: '카테고리' },
  { key: 'owner', label: '소유자' },
  { key: 'institution', label: '기관' },
  { key: 'accountName', label: '계좌명' },
  { key: 'strategy', label: '운용전략' },
  { key: 'market', label: '시장' },
  { key: 'assetClass', label: '자산군' },
  { key: 'amount', label: '금액' },
  { key: 'memo', label: '메모' },
]

// 체크박스 aria-label 전용 — 컬럼 분리 이후 화면에는 이 조합 문자열이 그대로 보이지 않지만,
// 카테고리명을 먼저 말해 화면(왼쪽 카테고리·오른쪽 계좌 등) 순서와 맞춘다.
function accountLabel(snapshot: AssetSnapshot): string {
  return snapshot.accountName ? `${snapshot.categoryName} · ${snapshot.accountName}` : snapshot.categoryName
}

/** 행 단위 렌더에 필요한 공통 상태·핸들러. */
export interface AssetRowContext {
  selectedIds: Set<string>
  monthClosed: boolean
  canShare: boolean
  // 행별 진행 상태 — 한 행의 요청이 다른 행 버튼을 막지 않는다
  isSharePending: (id: string) => boolean
  isDeletePending: (id: string) => boolean
  labelOf: ReturnType<typeof useMeta>['labelOf']
  onToggleRow: (id: string) => void
  onToggleShare: (snapshot: AssetSnapshot) => void
  onDelete: (id: string) => void
}

// 행 작업 버튼의 접근 이름에 붙는 행 이름 — 카테고리에 계좌(없으면 메모)를 더해 같은 카테고리 행끼리 구분한다
function assetRowLabel(snapshot: AssetSnapshot): string {
  return [snapshot.categoryName, snapshot.accountName ?? snapshot.memo].filter(Boolean).join(' ')
}

function RowActions({ snapshot, row }: { snapshot: AssetSnapshot; row: AssetRowContext }) {
  const month = snapshot.entryDate.slice(0, 7)
  return (
    <ShareableRowActions
      itemLabel={assetRowLabel(snapshot)}
      // 단건 GET이 없어 수정·복제 페이지가 그 달 목록에서 기록을 찾는다 — 기준일의 월을 함께 싣는다.
      duplicateHref={`/finance/new?duplicateFrom=${snapshot.id}&month=${month}`}
      editHref={`/finance/${snapshot.id}/edit?month=${month}`}
      onToggleShare={() => row.onToggleShare(snapshot)}
      onDelete={() => row.onDelete(snapshot.id)}
      canShare={row.canShare}
      hasGroupId={!!snapshot.groupId}
      sharePending={row.isSharePending(snapshot.id)}
      deletePending={row.isDeletePending(snapshot.id)}
      locked={row.monthClosed}
      lockShare={row.monthClosed}
      lockTitle={MONTH_CLOSED_TITLE}
    />
  )
}

function RowCheckbox({ snapshot, row, className }: { snapshot: AssetSnapshot; row: AssetRowContext; className?: string }) {
  return (
    <Checkbox
      aria-label={`${fmtDate(snapshot.entryDate)} ${accountLabel(snapshot)} 선택`}
      checked={row.selectedIds.has(snapshot.id)}
      onCheckedChange={() => row.onToggleRow(snapshot.id)}
      disabled={row.monthClosed}
      title={row.monthClosed ? MONTH_CLOSED_TITLE : undefined}
      className={className}
    />
  )
}

function DesktopRow({ snapshot, row }: { snapshot: AssetSnapshot; row: AssetRowContext }) {
  const { labelOf } = row
  const marketLine = [labelOf('markets', snapshot.market), labelOf('assetClasses', snapshot.assetClass)].filter(Boolean).join(' · ')
  const ownerLine = [snapshot.accountOwner, snapshot.accountInstitution, snapshot.strategy].filter(Boolean).join(' · ')
  return (
    <tr className="border-t hover:bg-muted/30 transition-colors">
      <TableDataCell>
        <RowCheckbox snapshot={snapshot} row={row} />
      </TableDataCell>
      <TableDataCell className="text-muted-foreground whitespace-nowrap">{fmtDate(snapshot.entryDate)}</TableDataCell>
      <TableDataCell>
        <span className="inline-flex items-center gap-1.5">
          <Badge tone={assetCategoryBadgeTone(snapshot.rootCategoryId)} size="sm">{snapshot.categoryName}</Badge>
          <GroupSharedBadge groupId={snapshot.groupId} />
        </span>
        {/* 2xl 미만에서는 시장·자산군 열을 숨기고 카테고리 아래 보조 줄로 보인다 */}
        <span className="mt-0.5 block text-xs text-muted-foreground 2xl:hidden">{marketLine}</span>
      </TableDataCell>
      <TableDataCell className={cn('hidden 2xl:table-cell whitespace-nowrap', !snapshot.accountOwner && 'text-muted-foreground')}>{snapshot.accountOwner || '-'}</TableDataCell>
      <TableDataCell className={cn('hidden 2xl:table-cell whitespace-nowrap', !snapshot.accountInstitution && 'text-muted-foreground')}>{snapshot.accountInstitution ?? '-'}</TableDataCell>
      <TableDataCell className={cn('whitespace-nowrap', !snapshot.accountName && 'text-muted-foreground')}>
        {snapshot.accountName ?? '-'}
        {/* 2xl 미만에서는 소유자·기관·운용전략 열을 숨기고 계좌명 아래 보조 줄로 보인다 */}
        {ownerLine && <span className="mt-0.5 block text-xs text-muted-foreground 2xl:hidden">{ownerLine}</span>}
      </TableDataCell>
      <TableDataCell className={cn('hidden 2xl:table-cell whitespace-nowrap', !snapshot.strategy && 'text-muted-foreground')}>{snapshot.strategy ?? '-'}</TableDataCell>
      <TableDataCell className="hidden 2xl:table-cell">{labelOf('markets', snapshot.market)}</TableDataCell>
      <TableDataCell className="hidden 2xl:table-cell">{labelOf('assetClasses', snapshot.assetClass)}</TableDataCell>
      {/* 부채는 카테고리 배지로 구분한다 — 빨강은 시세 상승 색이라 금액에 칠하면 뜻이 섞인다 */}
      <TableDataCell className="tabular-nums whitespace-nowrap">
        <Amount value={snapshot.amount} currency="KRW" />
      </TableDataCell>
      <TableDataCell title={snapshot.memo ?? undefined} className={cn('max-w-48 truncate', !snapshot.memo && 'text-muted-foreground')}>{snapshot.memo ?? '-'}</TableDataCell>
      <TableDataCell>
        <div className="flex items-center justify-center">
          <RowActions snapshot={snapshot} row={row} />
        </div>
      </TableDataCell>
    </tr>
  )
}

// 2xl 미만에서는 열 5개를 숨기므로 균등 폭도 5열 기준이어야 한다 — 10열 기준(10%)만 두면 남는 절반이 "작업" 열로 몰린다
const COLUMN_WIDTH_CLASS = cn(evenColumnsClass(5), '2xl:[&>thead>tr>th:not(.w-px)]:w-[10%]')

interface TableProps {
  rows: AssetSnapshot[]
  row: AssetRowContext
  sortKey: SortKey
  sortDirection: 'asc' | 'desc'
  onSort: (key: SortKey) => void
  allSelected: boolean
  someSelected: boolean
  onToggleAll: () => void
}

export function AssetRecordTable({ rows, row, sortKey, sortDirection, onSort, allSelected, someSelected, onToggleAll }: TableProps) {
  return (
    // 1440px(사이드바 포함)에서도 작업 열이 잘리지 않게 덜 중요한 열(소유자·기관·운용전략·시장·자산군)은 2xl부터 열로 펼친다
    <div className="hidden overflow-x-auto lg:block rounded-xl border border-border scroll-cue-x" role="region" aria-label="자산 기록 표" tabIndex={0}>
      <table className={cn('w-full min-w-[860px] 2xl:min-w-[1200px] text-sm', COLUMN_WIDTH_CLASS)} aria-label="자산 기록">
        <thead className="bg-muted/50">
          <tr>
            <TableHeadCell className="w-px">
              <Checkbox
                aria-label="전체 선택"
                checked={allSelected}
                indeterminate={someSelected && !allSelected}
                onCheckedChange={onToggleAll}
                disabled={row.monthClosed}
                title={row.monthClosed ? MONTH_CLOSED_TITLE : undefined}
              />
            </TableHeadCell>
            <SortableHeadCell sortKey="entryDate" activeKey={sortKey} direction={sortDirection} onSort={onSort}>기준일</SortableHeadCell>
            <SortableHeadCell sortKey="category" activeKey={sortKey} direction={sortDirection} onSort={onSort}>카테고리</SortableHeadCell>
            <SortableHeadCell className="hidden 2xl:table-cell" sortKey="owner" activeKey={sortKey} direction={sortDirection} onSort={onSort}>소유자</SortableHeadCell>
            <SortableHeadCell className="hidden 2xl:table-cell" sortKey="institution" activeKey={sortKey} direction={sortDirection} onSort={onSort}>기관</SortableHeadCell>
            <SortableHeadCell sortKey="accountName" activeKey={sortKey} direction={sortDirection} onSort={onSort}>계좌명</SortableHeadCell>
            <SortableHeadCell className="hidden 2xl:table-cell" sortKey="strategy" activeKey={sortKey} direction={sortDirection} onSort={onSort}>운용전략</SortableHeadCell>
            <SortableHeadCell className="hidden 2xl:table-cell" sortKey="market" activeKey={sortKey} direction={sortDirection} onSort={onSort}>시장</SortableHeadCell>
            <SortableHeadCell className="hidden 2xl:table-cell" sortKey="assetClass" activeKey={sortKey} direction={sortDirection} onSort={onSort}>자산군</SortableHeadCell>
            <SortableHeadCell numeric sortKey="amount" activeKey={sortKey} direction={sortDirection} onSort={onSort}>금액</SortableHeadCell>
            <SortableHeadCell sortKey="memo" activeKey={sortKey} direction={sortDirection} onSort={onSort}>메모</SortableHeadCell>
            <TableHeadCell className="w-px whitespace-nowrap">작업</TableHeadCell>
          </tr>
        </thead>
        <tbody>
          {rows.map((snapshot) => (
            <DesktopRow key={snapshot.id} snapshot={snapshot} row={row} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MobileItem({ snapshot, row }: { snapshot: AssetSnapshot; row: AssetRowContext }) {
  const { labelOf } = row
  const accountLine = [snapshot.accountOwner, snapshot.accountInstitution, snapshot.accountName, snapshot.strategy].filter(Boolean).join(' · ')
  return (
    <li className="px-4 py-4">
      <div className="flex items-start gap-3">
        <RowCheckbox snapshot={snapshot} row={row} className="mt-1" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <Badge tone={assetCategoryBadgeTone(snapshot.rootCategoryId)} size="sm" overflow="truncate">{snapshot.categoryName}</Badge>
            <GroupSharedBadge groupId={snapshot.groupId} />
            <span className="text-xs text-muted-foreground">{fmtDate(snapshot.entryDate)}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className="min-w-0 truncate text-sm text-muted-foreground">{snapshot.memo}</p>
            <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums">
              <Amount value={snapshot.amount} currency="KRW" />
            </span>
          </div>
          {/* 소유자·기관·계좌명·전략은 길어 작업 버튼과 같은 줄에 두면 거의 항상 잘린다 — 버튼 없는 별도 줄로 분리한다.
              순서는 데스크톱 표 컬럼(소유자→기관→계좌명→전략→시장→자산군)과 같다. */}
          {accountLine && <p className="mt-1 truncate text-xs text-muted-foreground">{accountLine}</p>}
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {[labelOf('markets', snapshot.market), labelOf('assetClasses', snapshot.assetClass)].filter(Boolean).join(' · ')}
            </p>
            <RowActions snapshot={snapshot} row={row} />
          </div>
        </div>
      </div>
    </li>
  )
}

export function AssetRecordMobileList({ rows, row }: { rows: AssetSnapshot[]; row: AssetRowContext }) {
  return (
    <ul className="m-0 list-none divide-y rounded-xl border border-border p-0 lg:hidden" aria-label="자산 기록">
      {rows.map((snapshot) => (
        <MobileItem key={snapshot.id} snapshot={snapshot} row={row} />
      ))}
    </ul>
  )
}
