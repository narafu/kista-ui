'use client'

import { useState } from 'react'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useStrategyOrdersQuery, orderStatusBadgeClass } from '@entities/order'
import { directionBadgeClass } from '@entities/trade'
import { useMeta } from '@entities/meta'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { Badge } from '@shared/ui/Badge'
import { DATE_GROUP_LABEL_CLASS } from '@shared/ui/dateGroup'
import { evenColumnsClass, TableHeadCell } from '@shared/ui/TableHeadCell'
import { TableDataCell } from '@shared/ui/TableDataCell'
import { RangeFilterControls } from '@shared/ui/range-filter/RangeFilterControls'
import { fmtDate, fmtQuantity, fmtShares, fmtUsd } from '@shared/lib/format'
import { cn, groupConsecutiveBy, toNum } from '@shared/lib/utils'
import { resolveRangeStrict } from '@shared/lib/date-range'
import { useRangeFilterState } from '@shared/lib/hooks/use-range-filter-state'
import { ALL_FILTER_VALUE, OrderHistoryFilters, type OrderHistoryFilterValue } from './OrderHistoryFilters'

const DEFAULT_STATUS_FILTER = 'FILLED'

interface Props {
  strategyId: string
}

// 체결 수량이 있으면 체결/주문 수량, 없거나 0이면(장중 취소 후 미체결 포함) 주문 수량
export function OrderQuantity({ o }: { o: { quantity: number; filledQuantity?: number | null } }) {
  if (!o.filledQuantity) return <>{fmtShares(o.quantity)}</>
  return (
    <span>
      {o.filledQuantity === o.quantity
        ? <span className="font-medium">{fmtShares(o.filledQuantity)}</span>
        : <><span className="font-medium">{fmtQuantity(o.filledQuantity)}</span><span className="text-muted-foreground text-xs">/{fmtShares(o.quantity)}</span></>}
    </span>
  )
}

export function StrategyOrderHistory({ strategyId }: Props) {
  const { labelOf } = useMeta()
  const { rangeType, customFrom, customTo, pageSize, setRangeType, setCustomFrom, setCustomTo, setPageSize } = useRangeFilterState()
  const [directionFilter, setDirectionFilter] = useState<OrderHistoryFilterValue>(ALL_FILTER_VALUE)
  const [orderTypeFilter, setOrderTypeFilter] = useState<OrderHistoryFilterValue>(ALL_FILTER_VALUE)
  const [statusFilter, setStatusFilter] = useState<OrderHistoryFilterValue>(DEFAULT_STATUS_FILTER)

  const range = resolveRangeStrict(rangeType, customFrom, customTo) // null이면 커스텀 기간 미완성 — 조회 보류
  const serverFilter = (v: OrderHistoryFilterValue) => (v === ALL_FILTER_VALUE ? undefined : v)
  const { items, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = useStrategyOrdersQuery(
    strategyId,
    { from: range?.from, to: range?.to, direction: serverFilter(directionFilter), orderType: serverFilter(orderTypeFilter), status: serverFilter(statusFilter), size: Number(pageSize) },
    { enabled: range !== null },
  )
  // 커스텀 기간이 미완성이면 쿼리가 꺼져 키가 '전체' 기간과 같아지므로 캐시된 전체 목록을 보이지 않는다
  const orders = range ? items : []
  // 서버 필터라 원본 유무는 모른다 — 기본값에서 벗어난 조건(방향·유형·상태 → 기간) 순으로 빈 결과를 설명한다. 상태 '전체'는 기본(체결)보다 넓어 조건이 아니다
  const emptyMessage = directionFilter !== ALL_FILTER_VALUE || orderTypeFilter !== ALL_FILTER_VALUE || (statusFilter !== ALL_FILTER_VALUE && statusFilter !== DEFAULT_STATUS_FILTER)
    ? '조건에 맞는 주문이 없습니다.'
    : rangeType === 'all' ? '주문 내역이 없습니다.' : '해당 기간에 주문 내역이 없습니다.'
  // 날짜(fmtDate 결과)별 그룹 — 입력 순서 유지
  const groups = groupConsecutiveBy(orders, (o) => fmtDate(o.tradeDate))

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <SectionTitle>주문 내역</SectionTitle>
            <RefreshingStatus active={isPlaceholderData} />
          </div>
          <RangeFilterControls
            rangeType={rangeType}
            onRangeChange={setRangeType}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            customFrom={customFrom}
            customTo={customTo}
            onCustomFromChange={setCustomFrom}
            onCustomToChange={setCustomTo}
            extraFilters={
              <OrderHistoryFilters
                direction={directionFilter}
                orderType={orderTypeFilter}
                status={statusFilter}
                onDirectionChange={setDirectionFilter}
                onOrderTypeChange={setOrderTypeFilter}
                onStatusChange={setStatusFilter}
              />
            }
          />
          <div className="lg:hidden">
            <OrderHistoryFilters
              direction={directionFilter}
              orderType={orderTypeFilter}
              status={statusFilter}
              onDirectionChange={setDirectionFilter}
              onOrderTypeChange={setOrderTypeFilter}
              onStatusChange={setStatusFilter}
            />
          </div>
        </div>
      </div>
      <div>
        {isLoading ? (
          <LoadingRow />
        ) : isError ? (
          <div className="px-6 pb-6"><SectionError message="주문 내역을 불러오지 못했습니다." error={error} /></div>
        ) : orders.length === 0 ? (
          <EmptyState variant="text" message={emptyMessage} />
        ) : (
          <div aria-busy={isPlaceholderData}>
            {/* 모바일: 카드 리스트 */}
            <div className="space-y-2 p-4 lg:hidden">
              {groups.map((g, i) => (
                <div key={`${g.key}-${i}`} className="space-y-1.5">
                  <div className={DATE_GROUP_LABEL_CLASS}>{g.key}</div>
                  {g.items.map((o) => (
                    <div key={o.id} className="rounded-lg border border-border bg-card px-3 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <Badge tone="none" size="sm" className={directionBadgeClass(o.direction)}>
                            {labelOf('orderDirections', o.direction)}
                          </Badge>
                          <Badge tone="neutral" size="sm">
                            {labelOf('orderTypes', o.orderType)}
                          </Badge>
                        </div>
                        <Badge tone="none" size="sm" className={orderStatusBadgeClass(o.status)}>
                          {labelOf('orderStatuses', o.status)}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-muted-foreground">
                          주문가 <span className="whitespace-nowrap tabular-nums font-semibold text-foreground">${fmtUsd(toNum(o.price))}</span> · 수량 <span className="whitespace-nowrap tabular-nums font-semibold text-foreground"><OrderQuantity o={o} /></span>
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-muted-foreground">
                          체결가 <span className="tabular-nums font-semibold text-foreground">{o.filledPrice != null ? `$${fmtUsd(toNum(o.filledPrice))}` : '-'}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="hidden overflow-x-auto lg:block" role="region" aria-label="주문 내역" tabIndex={0}>
              {/* PC 2단(xl)에서는 반 폭에 7열이 들어가도록 셀 여백·머리글 자간을 줄인다 */}
              <table className={cn('w-full text-sm xl:[&_td]:px-1.5 xl:[&_th]:px-1.5 xl:[&_th]:tracking-normal', evenColumnsClass(7))}>
                <thead className="bg-muted/50">
                  <tr>
                    <TableHeadCell className="whitespace-nowrap">날짜</TableHeadCell>
                    <TableHeadCell className="whitespace-nowrap">방향</TableHeadCell>
                    <TableHeadCell className="whitespace-nowrap">유형</TableHeadCell>
                    <TableHeadCell numeric className="whitespace-nowrap">주문가</TableHeadCell>
                    <TableHeadCell numeric className="whitespace-nowrap">수량</TableHeadCell>
                    <TableHeadCell numeric className="whitespace-nowrap">체결가</TableHeadCell>
                    <TableHeadCell className="whitespace-nowrap">상태</TableHeadCell>
                  </tr>
                </thead>
                {groups.map((g, i) => (
                  <tbody key={`${g.key}-${i}`}>
                    {g.items.map((o, j) => (
                      <tr key={o.id} className="border-t hover:bg-muted/30 transition-colors">
                        {/* 하루 여러 건은 날짜 셀 하나로 묶는다 */}
                        {j === 0 && (
                          <th scope="rowgroup" rowSpan={g.items.length} className="px-4 py-3 text-center align-middle font-normal whitespace-nowrap tabular-nums text-muted-foreground">{g.key}</th>
                        )}
                        <TableDataCell className="whitespace-nowrap">
                          <Badge tone="none" size="sm" className={directionBadgeClass(o.direction)}>
                            {labelOf('orderDirections', o.direction)}
                          </Badge>
                        </TableDataCell>
                        <TableDataCell className="whitespace-nowrap">
                          <Badge tone="neutral" size="sm">
                            {labelOf('orderTypes', o.orderType)}
                          </Badge>
                        </TableDataCell>
                        <TableDataCell className="tabular-nums whitespace-nowrap">${fmtUsd(toNum(o.price))}</TableDataCell>
                        <TableDataCell className="tabular-nums whitespace-nowrap">
                          <OrderQuantity o={o} />
                        </TableDataCell>
                        <TableDataCell className="tabular-nums whitespace-nowrap">
                          {o.filledPrice != null ? `$${fmtUsd(toNum(o.filledPrice))}` : <span className="text-muted-foreground">-</span>}
                        </TableDataCell>
                        <TableDataCell className="whitespace-nowrap">
                          <Badge tone="none" size="sm" className={orderStatusBadgeClass(o.status)}>
                            {labelOf('orderStatuses', o.status)}
                          </Badge>
                        </TableDataCell>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
            <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
          </div>
        )}
      </div>
    </Surface>
  )
}
