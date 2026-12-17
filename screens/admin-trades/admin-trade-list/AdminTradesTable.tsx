import { useMeta } from '@domains/meta/providers/MetaProvider'
import { fmtDate, fmtMoney, fmtShares } from '@shared/lib/format'
import { toCurrency } from '@shared/lib/api-schema'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { orderStatusBadgeClass } from '@domains/strategy/order/model/status-badge'
import { Badge } from '@shared/ui/Badge'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { cn } from '@shared/lib/utils'
import type { AdminTrade } from '@domains/admin/model/types'

interface Props {
  trades: AdminTrade[]
}

export function AdminTradesTable({ trades }: Props) {
  const { labelOf } = useMeta()

  return (
    <div className="rounded-xl border border-border overflow-x-auto scroll-cue-x" role="region" aria-label="거래 내역" tabIndex={0}>
      <table className={cn('min-w-[960px] w-full text-sm', evenColumnsClass(9))}>
        <thead className="bg-muted/50 border-b border-border">
          <tr>
            <TableHeadCell className="whitespace-nowrap">날짜</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">소유자</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">전략</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">종목</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">방향</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">유형</TableHeadCell>
            <TableHeadCell numeric className="whitespace-nowrap">가격</TableHeadCell>
            <TableHeadCell numeric className="whitespace-nowrap">수량</TableHeadCell>
            <TableHeadCell className="whitespace-nowrap">상태</TableHeadCell>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {trades.map((trade) => {
            return (
              <tr
                key={trade.id}
                className="hover:bg-muted/30 transition-colors"
              >
                <TableDataCell className="text-muted-foreground whitespace-nowrap">{fmtDate(trade.tradeDate)}</TableDataCell>
                <TableDataCell className="font-medium whitespace-nowrap">{trade.ownerNickname ?? '-'}</TableDataCell>
                <TableDataCell className="text-muted-foreground whitespace-nowrap">{trade.strategyType ? labelOf('strategyTypes', trade.strategyType) : '-'}</TableDataCell>
                <TableDataCell className="whitespace-nowrap">{trade.ticker}</TableDataCell>
                <TableDataCell className="whitespace-nowrap">
                  <Badge tone="none" size="sm" className={directionBadgeClass(trade.direction)}>{labelOf('orderDirections', trade.direction)}</Badge>
                </TableDataCell>
                <TableDataCell className="text-muted-foreground whitespace-nowrap">{labelOf('orderTypes', trade.orderType)}</TableDataCell>
                <TableDataCell className="tabular-nums whitespace-nowrap">{fmtMoney(trade.price, toCurrency(trade.currency) ?? 'USD')}</TableDataCell>
                <TableDataCell className="tabular-nums whitespace-nowrap">{fmtShares(trade.quantity)}</TableDataCell>
                <TableDataCell className="whitespace-nowrap">
                  <Badge tone="none" className={orderStatusBadgeClass(trade.status)}>
                    {labelOf('orderStatuses', trade.status)}
                  </Badge>
                </TableDataCell>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
