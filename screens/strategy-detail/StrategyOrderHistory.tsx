'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useAwaitsClose, useStrategyOrdersQuery } from '@domains/strategy/order/hooks/useStrategyOrdersQuery'
import { orderStatusBadgeClass } from '@domains/strategy/order/model/status-badge'
import { type StrategyOrder } from '@domains/strategy/order/model/types'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { RangeFilterControls } from '@domains/meta/ui/RangeFilterControls'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { Badge } from '@shared/ui/Badge'
import { DataList, type DataListColumn } from '@shared/ui/data-list/DataList'
import { fmtDate, fmtQuantity, fmtShares, fmtUsd } from '@shared/lib/format'
import { PAGE_SIZE, resolveRangeStrict } from '@shared/lib/date-range'
import { useUrlRange, useUrlState } from '@shared/lib/hooks/use-url-state'
import { ALL_FILTER_VALUE, HAS_FILL_FILTER_VALUE, OrderHistoryFilters, type OrderHistoryFilterValue } from './OrderHistoryFilters'

// 접수 주문이 목록에 나오지 않는 조건 — 장중에는 산 주문이 있어도 비어 보인다
const FILL_FILTERS: OrderHistoryFilterValue[] = [HAS_FILL_FILTER_VALUE, 'FILLED', 'PARTIALLY_FILLED']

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
  const { meta, labelOf } = useMeta()
  const { rangeType, customFrom, customTo, setRangeType, setCustomFrom, setCustomTo } = useUrlRange('ord')
  // 주소에 모르는 값이 있으면 기본값으로 읽고, 기본값은 주소에 남기지 않는다
  const parseCode = (codes: { code: string }[] | undefined, fallback: string) => (raw: string | null): OrderHistoryFilterValue =>
    raw !== null && (raw === ALL_FILTER_VALUE || codes?.some((c) => c.code === raw)) ? raw : fallback
  const [directionFilter, setDirectionParam] = useUrlState('ordDirection', parseCode(meta.orderDirections, ALL_FILTER_VALUE))
  const [orderTypeFilter, setOrderTypeParam] = useUrlState('ordType', parseCode(meta.orderTypes, ALL_FILTER_VALUE))
  const [statusFilter, setStatusParam] = useUrlState('ordStatus', parseCode(meta.orderStatuses, HAS_FILL_FILTER_VALUE))
  const setDirectionFilter = (v: OrderHistoryFilterValue) => setDirectionParam(v === ALL_FILTER_VALUE ? null : v)
  const setOrderTypeFilter = (v: OrderHistoryFilterValue) => setOrderTypeParam(v === ALL_FILTER_VALUE ? null : v)
  const setStatusFilter = (v: OrderHistoryFilterValue) => setStatusParam(v === HAS_FILL_FILTER_VALUE ? null : v)

  const range = resolveRangeStrict(rangeType, customFrom, customTo) // null이면 커스텀 기간 미완성 — 조회 보류
  const hasFill = statusFilter === HAS_FILL_FILTER_VALUE
  const serverFilter = (v: OrderHistoryFilterValue) => (v === ALL_FILTER_VALUE ? undefined : v)
  const common = { ...range, direction: serverFilter(directionFilter), orderType: serverFilter(orderTypeFilter) }
  const { items, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = useStrategyOrdersQuery(
    strategyId,
    { ...common, ...(hasFill ? { hasFill } : { status: serverFilter(statusFilter) }), size: PAGE_SIZE },
    { enabled: range !== null },
  )
  const awaitsClose = useAwaitsClose(strategyId, common, { enabled: range !== null && FILL_FILTERS.includes(statusFilter) })
  // 커스텀 기간이 미완성이면 쿼리가 꺼져 키가 '전체' 기간과 같아지므로 캐시된 전체 목록을 보이지 않는다
  const orders = range ? items : []
  // 서버 필터라 원본 유무는 모른다 — 기본값에서 벗어난 조건(방향·유형·상태 → 기간) 순으로 빈 결과를 설명한다. 기본(체결분 있음)은 취소된 주문이 있어도 비므로 "주문이 없다"고 하지 않는다
  const emptyMessage = directionFilter !== ALL_FILTER_VALUE || orderTypeFilter !== ALL_FILTER_VALUE || (statusFilter !== ALL_FILTER_VALUE && !hasFill)
    ? '조건에 맞는 주문이 없습니다.'
    : `${rangeType === 'all' ? '' : '해당 기간에 '}${hasFill ? '체결된 주문이' : '주문 내역이'} 없습니다.`
  const columns: DataListColumn<StrategyOrder>[] = [
    {
      key: 'direction',
      header: '방향',
      mobile: 'title',
      className: 'whitespace-nowrap',
      cell: (o) => <Badge tone="none" size="sm" className={directionBadgeClass(o.direction)}>{labelOf('orderDirections', o.direction)}</Badge>,
    },
    { key: 'orderType', header: '유형', mobile: 'title', className: 'whitespace-nowrap', cell: (o) => <Badge tone="neutral" size="sm">{labelOf('orderTypes', o.orderType)}</Badge> },
    { key: 'price', header: '주문가', numeric: true, cell: (o) => `$${fmtUsd(o.price)}` },
    { key: 'quantity', header: '수량', numeric: true, cell: (o) => <OrderQuantity o={o} /> },
    { key: 'filledPrice', header: '체결가', numeric: true, cell: (o) => (o.filledPrice != null ? `$${fmtUsd(o.filledPrice)}` : <span className="text-muted-foreground">-</span>) },
    {
      key: 'status',
      header: '상태',
      mobile: 'badge',
      className: 'whitespace-nowrap',
      cell: (o) => <Badge tone="none" size="sm" className={orderStatusBadgeClass(o.status)}>{labelOf('orderStatuses', o.status)}</Badge>,
    },
  ]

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
          {awaitsClose && <p className="text-sm text-muted-foreground">접수된 주문의 체결 결과는 장 마감 후 표시됩니다.</p>}
        </div>
      </div>
      <div aria-busy={isPlaceholderData}>
        <DataList
          label="주문 내역"
          rows={orders}
          columns={columns}
          rowKey={(o) => o.id}
          isLoading={isLoading}
          isError={isError}
          error={error}
          errorMessage="주문 내역을 불러오지 못했습니다."
          empty={emptyMessage}
          groupBy={{ header: '날짜', key: (o) => fmtDate(o.tradeDate) }}
          loadMore={{ hasMore: hasNextPage, isFetching: isFetchingNextPage, isError: isFetchNextPageError, onLoadMore: fetchNextPage }}
          // PC 2단(xl)에서는 반 폭에 7열이 들어가도록 셀 여백·머리글 자간을 줄인다. 1.5면 1280px에서 "부분체결" 배지가 잘린다
          tableClassName="xl:[&_td]:px-1 xl:[&_th]:px-1 xl:[&_th]:tracking-normal"
        />
      </div>
    </Surface>
  )
}
