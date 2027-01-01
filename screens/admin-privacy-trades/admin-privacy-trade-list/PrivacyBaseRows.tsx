'use client'

import { ChevronRight, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { IconButton } from '@shared/ui/IconButton'
import { fmtUsd, fmtSignedUsd, roundMoney } from '@shared/lib/format/money'
import { fmtShares } from '@shared/lib/format/number'
import { fmtDate } from '@shared/lib/format/date'
import { pnlTextClass } from '@shared/lib/format/pnl'
import { cn } from '@shared/lib/utils'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { Badge } from '@shared/ui/Badge'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import type { AdminPrivacyBase, AdminPrivacyOrder } from '@domains/admin/privacy/model/types'

// P 매매표 한 건의 표시 — 모바일 카드(MobileBaseCard)와 데스크탑 표 행(FragmentRow), 둘이 함께 쓰는 주문 명세

// 필요한 카테고리만 좁힌 labelOf (MetaProvider.labelOf를 그대로 넘길 수 있다)
type OrderLabelOf = (category: 'orderDirections' | 'orderTypes', code: string) => string

// 수량이 빈 매도는 "수량 없음"이 아니라 앞선 매도를 뺀 잔량을 모두 파는 주문이다
function quantityText(order: AdminPrivacyOrder): string | null {
  if (order.quantity != null) return fmtShares(order.quantity)
  return order.direction === 'SELL' ? '잔량 전부' : null
}

// 확인·입력 다이얼로그에서 어느 매매표의 주문인지 밝힌다 — 여러 날짜를 펼쳐 두면 헷갈린다
export function describeBase(base: Pick<AdminPrivacyBase, 'releaseDate' | 'ticker'>): string {
  return `${fmtDate(base.releaseDate)} 발행 ${base.ticker} 매매표`
}

export function describeOrder(order: AdminPrivacyOrder, labelOf: OrderLabelOf): string {
  const text = quantityText(order)
  const qty = text ? ` × ${text}` : ''
  return `${labelOf('orderDirections', order.direction)} ${labelOf('orderTypes', order.orderType)} $${fmtUsd(order.price)}${qty}`
}

// 모바일 카드와 데스크탑 행이 같은 props를 받는다
interface BaseRowProps {
  base: AdminPrivacyBase
  open: boolean
  onToggle: () => void
  onEditBase: () => void
  onEditOrder: (order: AdminPrivacyOrder) => void
  onAddOrder: () => void
  onDeleteOrder: (order: AdminPrivacyOrder) => void
}

export function MobileBaseCard({
  base: b, open, onToggle, onEditBase, onEditOrder, onAddOrder, onDeleteOrder,
}: BaseRowProps) {
  return (
    <article className="rounded-xl border border-border bg-card/70 px-4 py-3 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        {/* 카드 헤더 전체가 아코디언 토글 — 데스크탑 표의 IconButton 토글과 같은 aria-expanded/controls */}
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            className="flex min-h-10 w-full items-center justify-between gap-3 text-left"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={open ? `privacy-base-${b.id}-mobile` : undefined}
          >
            {/* 날짜·종목을 한 줄로 — 카드 높이를 줄여 목록을 한눈에 훑게 한다 */}
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="text-base font-extrabold tracking-tight">{b.ticker}</span>
              <span className="text-xs font-medium text-muted-foreground">{fmtDate(b.releaseDate)}</span>
            </span>
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{b.orders.length}건</span>
              {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            </span>
          </button>
        </h3>
        <IconButton onClick={onEditBase} aria-label={`${fmtDate(b.releaseDate)} ${b.ticker} 매매표 수정`}>
          <Pencil className="size-4" />
        </IconButton>
      </div>

      {/* 지표 4개는 타일 대신 라벨-값 2열 목록 — 카드 하나가 화면을 덜 차지하게 */}
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
        <Metric label="시작금액" value={`$${fmtUsd(b.currentCycleStart)}`} valueClassName="tabular-nums" />
        <Metric
          label="실현손익"
          value={fmtSignedUsd(b.currentCycleRealizedPnl)}
          valueClassName={`tabular-nums ${pnlTextClass(roundMoney(b.currentCycleRealizedPnl, 'USD'))}`}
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
      {orders.length > 0 && (
        // 모바일 카드 안쪽 폭(360px 화면 약 294px)보다 표 최소 폭(배지·가격·수량·버튼 2개 약 380px)이 넓다 — 화면 대신 표만 가로로 민다
        <div className="overflow-x-auto">
          <OrderDetailsTable orders={orders} onEditOrder={onEditOrder} onDeleteOrder={onDeleteOrder} />
        </div>
      )}
    </div>
  )
}

const LAST_ORDER_HINT = '주문이 하나뿐이면 삭제할 수 없습니다. 다른 주문을 먼저 추가하세요.'

function OrderDetailsTable({
  orders, onEditOrder, onDeleteOrder,
}: {
  orders: AdminPrivacyBase['orders']
  onEditOrder: (order: AdminPrivacyOrder) => void
  onDeleteOrder: (order: AdminPrivacyOrder) => void
}) {
  const { labelOf } = useMeta()
  // 서버는 매매표의 마지막 주문 삭제를 400으로 거절한다 — 누르기 전에 막고 이유를 붙인다
  const lastOrder = orders.length <= 1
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
            <TableDataCell className={cn(ORDER_DETAILS_CELL_CLASS, 'tabular-nums whitespace-nowrap')}>{quantityText(o) ?? '-'}</TableDataCell>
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
                  disabled={lastOrder}
                  aria-description={lastOrder ? LAST_ORDER_HINT : undefined}
                  title={lastOrder ? LAST_ORDER_HINT : undefined}
                  className="text-destructive hover:text-destructive disabled:opacity-40"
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

export function FragmentRow({
  base: b, open, onToggle, onEditBase, onEditOrder, onAddOrder, onDeleteOrder,
}: BaseRowProps) {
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
            aria-label={`${fmtDate(b.releaseDate)} ${b.ticker} 주문 명세`}
          >
            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
          </IconButton>
        </TableDataCell>
        <TableDataCell className="text-muted-foreground whitespace-nowrap">{fmtDate(b.releaseDate)}</TableDataCell>
        <TableDataCell className="whitespace-nowrap">{b.ticker}</TableDataCell>
        <TableDataCell className="tabular-nums whitespace-nowrap">${fmtUsd(b.currentCycleStart)}</TableDataCell>
        <TableDataCell className="tabular-nums whitespace-nowrap">{b.avgPrice == null ? '-' : `$${fmtUsd(b.avgPrice)}`}</TableDataCell>
        <TableDataCell className="tabular-nums whitespace-nowrap">{fmtShares(b.holdings)}</TableDataCell>
        <TableDataCell className={`tabular-nums whitespace-nowrap ${pnlTextClass(roundMoney(b.currentCycleRealizedPnl, 'USD'))}`}>
          {fmtSignedUsd(b.currentCycleRealizedPnl)}
        </TableDataCell>
        <TableDataCell className="tabular-nums text-muted-foreground whitespace-nowrap">{b.orders.length}건</TableDataCell>
        <TableDataCell className="whitespace-nowrap">
          <IconButton
            onClick={(e) => { e.stopPropagation(); onEditBase() }}
            aria-label={`${fmtDate(b.releaseDate)} ${b.ticker} 매매표 수정`}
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
