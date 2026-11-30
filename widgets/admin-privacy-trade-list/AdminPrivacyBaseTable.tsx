'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { ChevronRight, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@shared/ui/IconButton'
import { fmtShares, fmtUsd, fmtSignedUsd, pnlTextClass } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { directionBadgeClass } from '@entities/trade'
import { useMeta } from '@entities/meta'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionError } from '@shared/ui/SectionError'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import type { RangePreset } from '@shared/lib/date-range'
import { Badge } from '@shared/ui/Badge'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { PageSizeSelector } from '@shared/ui/PageSizeSelector'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { $api } from '@shared/api/client'
import { privacyRangeParams, useAdminPrivacyBasesQuery } from '@entities/privacy'
import type { AdminPrivacyBase, AdminPrivacyOrder } from '@entities/privacy'
import { PrivacyBaseFormDialog } from './PrivacyBaseFormDialog'
import { PrivacyOrderFormDialog } from './PrivacyOrderFormDialog'

// 필요한 카테고리만 좁힌 labelOf (MetaProvider.labelOf를 그대로 넘길 수 있다)
type OrderLabelOf = (category: 'orderDirections' | 'orderTypes', code: string) => string

function describeOrder(order: AdminPrivacyOrder, labelOf: OrderLabelOf): string {
  const qty = order.quantity == null ? '' : ` × ${fmtShares(order.quantity)}`
  return `${labelOf('orderDirections', order.direction)} ${labelOf('orderTypes', order.orderType)} $${fmtUsd(order.price)}${qty}`
}

interface Props {
  // 기간 프리셋과 URL의 from/to·size — 서버 조회 조건(privacyRangeParams)으로 바꿔 보낸다
  range: RangePreset
  from?: string
  to?: string
  size: number
}

export function AdminPrivacyBaseTable({ range, from, to, size }: Props) {
  const { labelOf } = useMeta()
  const { items: allBases, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminPrivacyBasesQuery({ ...privacyRangeParams(range, from, to), size })
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [createOpen, setCreateOpen] = useState(false)
  // 서버 객체를 복사해 두면 뮤테이션 후 낡은 값이 남으므로 id만 보관하고 렌더 때 캐시에서 찾는다.
  // 대상이 캐시에서 사라지면 find가 undefined를 돌려줘 다이얼로그가 닫힌다.
  const [editBaseId, setEditBaseId] = useState<string | null>(null)
  const [editOrderRef, setEditOrderRef] = useState<{ baseId: string; orderId: string } | null>(null)
  const [addOrderBaseId, setAddOrderBaseId] = useState<string | null>(null)
  const [deleteOrderRef, setDeleteOrderRef] = useState<{ baseId: string; orderId: string } | null>(null)
  const deleteOrderMutation = $api.useMutation('delete', '/api/admin/privacy-trade-bases/{baseId}/orders/{orderId}')

  const findOrder = (ref: { baseId: string; orderId: string } | null) => {
    if (!ref) return undefined
    const order = allBases.find((b) => b.id === ref.baseId)?.orders.find((o) => o.id === ref.orderId)
    return order && { baseId: ref.baseId, order }
  }
  const editBase = allBases.find((b) => b.id === editBaseId)
  const editOrder = findOrder(editOrderRef)
  const deleteOrderTarget = findOrder(deleteOrderRef)
  const addOrderBase = allBases.find((b) => b.id === addOrderBaseId)
  // 기본('올해')·전체가 아닌 기간만 기간 조건으로 본다 — 서버 필터라 원본 유무는 모른다
  const isRangeFiltered = range !== 'ytd' && range !== 'all'

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function handleDeleteOrder() {
    if (!deleteOrderTarget) return
    deleteOrderMutation.mutate(
      { params: { path: { baseId: deleteOrderTarget.baseId, orderId: deleteOrderTarget.order.id } } },
      {
        onSuccess: () => {
          toast.success('주문을 삭제했습니다')
          setDeleteOrderRef(null)
        },
      },
    )
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <RefreshingStatus active={isPlaceholderData} />
        <div className="flex items-center gap-2">
          {/* 페이지 크기는 이 표에만 적용돼 차트 위가 아니라 표 머리에 둔다 — 값은 URL(size)이 SSOT */}
          <PageSizeSelector value={String(size)} />
          <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
          <Plus className="size-3.5" />
          매매표 등록
          </Button>
        </div>
      </div>

      {isError ? (
        <SectionError message="P 매매표를 불러오지 못했습니다." error={error} />
      ) : isLoading ? (
        <LoadingRow />
      ) : allBases.length === 0 ? (
        <EmptyState message={isRangeFiltered ? '선택한 기간에 매매표가 없습니다. 기간을 넓혀 보세요.' : 'P 매매표가 없습니다. 매매표 등록 버튼으로 추가할 수 있습니다.'} />
      ) : (
        <div aria-busy={isPlaceholderData}>
          {/* 위 차트 카드 제목(h2) 아래에 모바일 카드 h3이 이어 붙지 않도록 이 목록 자체의 제목을 둔다 */}
          <h2 className="sr-only">P 매매표 목록</h2>
          <div className="space-y-3 lg:hidden" data-testid="admin-privacy-mobile-list">
            {allBases.map((b) => {
              const open = expanded.has(b.id)
              return (
                <MobileBaseCard
                  key={b.id}
                  base={b}
                  open={open}
                  onToggle={() => toggle(b.id)}
                  onEditBase={() => setEditBaseId(b.id)}
                  onEditOrder={(order) => setEditOrderRef({ baseId: b.id, orderId: order.id })}
                  onAddOrder={() => setAddOrderBaseId(b.id)}
                  onDeleteOrder={(order) => setDeleteOrderRef({ baseId: b.id, orderId: order.id })}
                />
              )
            })}
          </div>

          <div className="hidden rounded-xl border border-border overflow-x-auto lg:block" role="region" aria-label="P 매매표 목록" tabIndex={0} data-testid="admin-privacy-desktop-table-wrap">
            <table className={cn('w-full text-sm min-w-[760px]', evenColumnsClass(7))} data-testid="admin-privacy-desktop-table">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <TableHeadCell className="w-px px-2"><span className="sr-only">펼치기</span></TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">날짜</TableHeadCell>
                  <TableHeadCell className="whitespace-nowrap">종목</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">사이클 시작금액</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">평단가</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">보유</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">실현손익</TableHeadCell>
                  <TableHeadCell numeric className="whitespace-nowrap">주문</TableHeadCell>
                  <TableHeadCell className="w-px whitespace-nowrap"><span className="sr-only">수정</span></TableHeadCell>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {allBases.map((b) => {
                  const open = expanded.has(b.id)
                  return (
                    <FragmentRow
                      key={b.id}
                      base={b}
                      open={open}
                      onToggle={() => toggle(b.id)}
                      onEditBase={() => setEditBaseId(b.id)}
                      onEditOrder={(order) => setEditOrderRef({ baseId: b.id, orderId: order.id })}
                      onAddOrder={() => setAddOrderBaseId(b.id)}
                      onDeleteOrder={(order) => setDeleteOrderRef({ baseId: b.id, orderId: order.id })}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
          <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
        </div>
      )}

      {createOpen && (
        <PrivacyBaseFormDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      )}

      {editBase && (
        <PrivacyBaseFormDialog base={editBase} open onClose={() => setEditBaseId(null)} />
      )}

      {editOrder && (
        <PrivacyOrderFormDialog baseId={editOrder.baseId} order={editOrder.order} open onClose={() => setEditOrderRef(null)} />
      )}

      {addOrderBase && (
        <PrivacyOrderFormDialog baseId={addOrderBase.id} open onClose={() => setAddOrderBaseId(null)} />
      )}

      <ConfirmDialog
        open={deleteOrderTarget != null}
        onOpenChange={(next) => { if (!next) setDeleteOrderRef(null) }}
        title="주문 삭제"
        description={deleteOrderTarget ? `${describeOrder(deleteOrderTarget.order, labelOf)} 주문을 삭제합니다.` : ''}
        onConfirm={handleDeleteOrder}
        pending={deleteOrderMutation.isPending}
      />
    </>
  )
}

function MobileBaseCard({
  base: b, open, onToggle, onEditBase, onEditOrder, onAddOrder, onDeleteOrder,
}: {
  base: AdminPrivacyBase
  open: boolean
  onToggle: () => void
  onEditBase: () => void
  onEditOrder: (order: AdminPrivacyOrder) => void
  onAddOrder: () => void
  onDeleteOrder: (order: AdminPrivacyOrder) => void
}) {
  return (
    <article className="rounded-xl border border-border bg-card/70 px-4 py-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        {/* 카드 헤더 전체가 아코디언 토글 — 데스크탑 표의 IconButton 토글과 같은 aria-expanded/controls */}
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-3 text-left"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={open ? `privacy-base-${b.id}-mobile` : undefined}
          >
            {/* 날짜·종목을 한 줄로 — 카드 높이를 줄여 목록을 한눈에 훑게 한다 */}
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="text-base font-extrabold tracking-tight">{b.ticker}</span>
              <span className="text-xs font-medium text-muted-foreground">{b.releaseDate}</span>
            </span>
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{b.orders.length}건</span>
              {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            </span>
          </button>
        </h3>
        <IconButton onClick={onEditBase} aria-label={`${b.releaseDate} ${b.ticker} 매매표 수정`}>
          <Pencil className="size-4" />
        </IconButton>
      </div>

      {/* 지표 4개는 타일 대신 라벨-값 2열 목록 — 카드 하나가 화면을 덜 차지하게 */}
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
        <Metric label="시작금액" value={`$${fmtUsd(b.currentCycleStart)}`} valueClassName="tabular-nums" />
        <Metric
          label="실현손익"
          value={fmtSignedUsd(b.currentCycleRealizedPnl)}
          valueClassName={`tabular-nums ${pnlTextClass(b.currentCycleRealizedPnl)}`}
        />
        <Metric label="평단가" value={b.avgPrice == null ? '-' : `$${fmtUsd(b.avgPrice)}`} valueClassName="tabular-nums" />
        <Metric label="보유" value={fmtShares(b.holdings)} />
      </dl>

      {open && (
        <div id={`privacy-base-${b.id}-mobile`} className="mt-3 border-t border-border pt-3">
          <OrderDetailsSection orders={b.orders} onEditOrder={onEditOrder} onAddOrder={onAddOrder} onDeleteOrder={onDeleteOrder} />
        </div>
      )}
    </article>
  )
}

function Metric({ label, value, valueClassName }: { label: string; value: string; valueClassName?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`text-sm font-semibold ${valueClassName ?? ''}`}>{value}</dd>
    </div>
  )
}

const ORDER_DETAILS_HEAD_CLASS = 'px-3 py-1 text-xs lg:text-xs font-medium normal-case tracking-normal text-muted-foreground'
const ORDER_DETAILS_CELL_CLASS = 'px-3 py-1 text-xs'

function OrderDetailsSection({
  orders, onEditOrder, onAddOrder, onDeleteOrder,
}: {
  orders: AdminPrivacyBase['orders']
  onEditOrder: (order: AdminPrivacyOrder) => void
  onAddOrder: () => void
  onDeleteOrder: (order: AdminPrivacyOrder) => void
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">주문 {orders.length}건</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5"
          onClick={(e) => { e.stopPropagation(); onAddOrder() }}
        >
          <Plus className="size-3.5" />주문 추가
        </Button>
      </div>
      {orders.length > 0 && <OrderDetailsTable orders={orders} onEditOrder={onEditOrder} onDeleteOrder={onDeleteOrder} />}
    </div>
  )
}

function OrderDetailsTable({
  orders, onEditOrder, onDeleteOrder,
}: {
  orders: AdminPrivacyBase['orders']
  onEditOrder: (order: AdminPrivacyOrder) => void
  onDeleteOrder: (order: AdminPrivacyOrder) => void
}) {
  const { labelOf } = useMeta()
  return (
    <table className={cn('w-full text-xs', evenColumnsClass(4))}>
      <thead>
        <tr>
          <TableHeadCell className={ORDER_DETAILS_HEAD_CLASS}>방향</TableHeadCell>
          <TableHeadCell className={ORDER_DETAILS_HEAD_CLASS}>유형</TableHeadCell>
          <TableHeadCell numeric className={ORDER_DETAILS_HEAD_CLASS}>가격</TableHeadCell>
          <TableHeadCell numeric className={ORDER_DETAILS_HEAD_CLASS}>수량</TableHeadCell>
          <TableHeadCell className={cn(ORDER_DETAILS_HEAD_CLASS, 'w-px')}><span className="sr-only">수정·삭제</span></TableHeadCell>
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => (
          <tr key={o.id}>
            <TableDataCell className={ORDER_DETAILS_CELL_CLASS}>
              <Badge tone="none" size="sm" className={directionBadgeClass(o.direction)}>{labelOf('orderDirections', o.direction)}</Badge>
            </TableDataCell>
            <TableDataCell className={cn(ORDER_DETAILS_CELL_CLASS, 'text-muted-foreground')}>{labelOf('orderTypes', o.orderType)}</TableDataCell>
            <TableDataCell className={cn(ORDER_DETAILS_CELL_CLASS, 'tabular-nums whitespace-nowrap')}>${fmtUsd(o.price)}</TableDataCell>
            <TableDataCell className={cn(ORDER_DETAILS_CELL_CLASS, 'tabular-nums whitespace-nowrap')}>{o.quantity == null ? '-' : fmtShares(o.quantity)}</TableDataCell>
            <TableDataCell className={cn(ORDER_DETAILS_CELL_CLASS, 'whitespace-nowrap')}>
              <span className="inline-flex items-center gap-1.5">
                <IconButton
                  onClick={(e) => { e.stopPropagation(); onEditOrder(o) }}
                  aria-label={`${describeOrder(o, labelOf)} 수정`}
                >
                  <Pencil className="size-4" />
                </IconButton>
                <IconButton
                  onClick={(e) => { e.stopPropagation(); onDeleteOrder(o) }}
                  aria-label={`${describeOrder(o, labelOf)} 삭제`}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </IconButton>
              </span>
            </TableDataCell>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function FragmentRow({
  base: b, open, onToggle, onEditBase, onEditOrder, onAddOrder, onDeleteOrder,
}: {
  base: AdminPrivacyBase
  open: boolean
  onToggle: () => void
  onEditBase: () => void
  onEditOrder: (order: AdminPrivacyOrder) => void
  onAddOrder: () => void
  onDeleteOrder: (order: AdminPrivacyOrder) => void
}) {
  return (
    <>
      <tr className="hover:bg-muted/30 transition-colors cursor-pointer" onClick={onToggle}>
        <TableDataCell className="px-2 py-3 text-muted-foreground">
          {/* 행 높이를 키우지 않도록 IconButton 기본 44px 대신 32px로 줄인다 — 행 전체 클릭으로도 펼쳐져 터치 영역은 그 이상이다 */}
          <IconButton
            className="-my-1 size-8"
            onClick={(e) => { e.stopPropagation(); onToggle() }}
            aria-expanded={open}
            aria-controls={open ? `privacy-base-${b.id}-details` : undefined}
            aria-label={`${b.releaseDate} ${b.ticker} 주문 명세`}
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </IconButton>
        </TableDataCell>
        <TableDataCell className="text-muted-foreground whitespace-nowrap">{b.releaseDate}</TableDataCell>
        <TableDataCell className="whitespace-nowrap">{b.ticker}</TableDataCell>
        <TableDataCell className="tabular-nums whitespace-nowrap">${fmtUsd(b.currentCycleStart)}</TableDataCell>
        <TableDataCell className="tabular-nums whitespace-nowrap">{b.avgPrice == null ? '-' : `$${fmtUsd(b.avgPrice)}`}</TableDataCell>
        <TableDataCell className="tabular-nums whitespace-nowrap">{fmtShares(b.holdings)}</TableDataCell>
        <TableDataCell className={`tabular-nums whitespace-nowrap ${pnlTextClass(b.currentCycleRealizedPnl)}`}>
          {fmtSignedUsd(b.currentCycleRealizedPnl)}
        </TableDataCell>
        <TableDataCell className="tabular-nums text-muted-foreground whitespace-nowrap">{b.orders.length}건</TableDataCell>
        <TableDataCell className="whitespace-nowrap">
          <IconButton
            onClick={(e) => { e.stopPropagation(); onEditBase() }}
            aria-label={`${b.releaseDate} ${b.ticker} 매매표 수정`}
          >
            <Pencil className="size-4" />
          </IconButton>
        </TableDataCell>
      </tr>
      {open && (
        <tr id={`privacy-base-${b.id}-details`} className="bg-muted/10">
          <td></td>
          <td colSpan={8} className="px-4 py-3">
            <OrderDetailsSection orders={b.orders} onEditOrder={onEditOrder} onAddOrder={onAddOrder} onDeleteOrder={onDeleteOrder} />
          </td>
        </tr>
      )}
    </>
  )
}
