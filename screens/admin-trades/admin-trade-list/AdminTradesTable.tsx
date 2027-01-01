import { useMeta } from '@domains/meta/providers/MetaProvider'
import { fmtMoney } from '@shared/lib/format/money'
import { fmtDate } from '@shared/lib/format/date'
import { toCurrency } from '@shared/lib/api-schema'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { orderStatusBadgeClass } from '@domains/strategy/order/model/status-badge'
import { OrderQuantity } from '@domains/strategy/order/ui/OrderQuantity'
import { Badge } from '@shared/ui/Badge'
import { DataList, type DataListColumn } from '@shared/ui/data-list/DataList'
import type { LoadMore } from '@shared/ui/data-list/LoadMoreButton'
import type { AdminTrade } from '@domains/admin/model/types'

interface Props {
  trades: AdminTrade[]
  isLoading?: boolean
  isError?: boolean
  error?: unknown
  empty: string
  loadMore?: LoadMore
}

export function AdminTradesTable({ trades, isLoading, isError, error, empty, loadMore }: Props) {
  const { labelOf } = useMeta()
  const money = (t: AdminTrade, value: number) => fmtMoney(value, toCurrency(t.currency) ?? 'USD')
  const columns: DataListColumn<AdminTrade>[] = [
    { key: 'owner', header: '소유자', className: 'font-medium whitespace-nowrap', cell: (t) => t.ownerNickname ?? '-' },
    { key: 'strategy', header: '전략', className: 'whitespace-nowrap text-muted-foreground', cell: (t) => (t.strategyType ? labelOf('strategyTypes', t.strategyType) : '-') },
    { key: 'ticker', header: '종목', mobile: 'title', className: 'whitespace-nowrap', cell: (t) => t.ticker },
    {
      key: 'direction',
      header: '방향',
      mobile: 'title',
      className: 'whitespace-nowrap',
      cell: (t) => <Badge tone="none" size="sm" className={directionBadgeClass(t.direction)}>{labelOf('orderDirections', t.direction)}</Badge>,
    },
    { key: 'orderType', header: '유형', className: 'whitespace-nowrap text-muted-foreground', cell: (t) => labelOf('orderTypes', t.orderType) },
    { key: 'price', header: '주문가', numeric: true, cell: (t) => money(t, t.price) },
    { key: 'filledPrice', header: '체결가', numeric: true, cell: (t) => (t.filledPrice != null ? money(t, t.filledPrice) : '-') },
    { key: 'quantity', header: '수량', numeric: true, cell: (t) => <OrderQuantity o={t} /> },
    {
      key: 'status',
      header: '상태',
      mobile: 'badge',
      className: 'whitespace-nowrap',
      cell: (t) => <Badge tone="none" size="sm" className={orderStatusBadgeClass(t.status)}>{labelOf('orderStatuses', t.status)}</Badge>,
    },
  ]

  return (
    <DataList
      label="거래 내역"
      rows={trades}
      columns={columns}
      rowKey={(t) => t.id}
      isLoading={isLoading}
      isError={isError}
      error={error}
      errorMessage="거래 내역을 불러오지 못했습니다."
      empty={empty}
      groupBy={{ header: '날짜', key: (t) => fmtDate(t.tradeDate) }}
      loadMore={loadMore}
    />
  )
}
