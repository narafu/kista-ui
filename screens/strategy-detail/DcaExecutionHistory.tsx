'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { RangeFilterControls } from '@domains/meta/ui/RangeFilterControls'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { dcaIndicatorLabel, formatDcaCondition, formatDcaSchedule } from '@domains/strategy/model/dcaFormat'
import { useDcaExecutionsQuery } from '@domains/strategy/hooks/useStrategyQueries'
import type { DcaExecution, DcaRule } from '@domains/strategy/model/types'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { Badge } from '@shared/ui/Badge'
import { DataList, type DataListColumn } from '@shared/ui/data-list/DataList'
import { fmtMoney } from '@shared/lib/format/money'
import { fmtDate } from '@shared/lib/format/date'
import { PAGE_SIZE, resolveRangeStrict } from '@shared/lib/date-range'
import { useUrlRange, useUrlState } from '@shared/lib/hooks/use-url-state'
import { DcaExecutionFilters } from './DcaExecutionFilters'
import { ALL_FILTER_VALUE } from './OrderHistoryFilters'
import { OrderQuantity } from '@domains/strategy/order/ui/OrderQuantity'

type ExecutionItem = DcaExecution

export function DcaExecutionHistory({ strategyId, rules }: { strategyId: string; rules: DcaRule[] }) {
  const { meta, labelOf } = useMeta()
  const { rangeType, setRangeType, customFrom, setCustomFrom, customTo, setCustomTo } = useUrlRange('dca')
  // 주소에 모르는 방향이나 지워진 규칙이 있으면 전체로 읽고, 전체는 주소에 남기지 않는다
  const [direction, setDirectionParam] = useUrlState('dcaDirection', (raw) => meta.orderDirections?.find((d) => d.code === raw)?.code ?? ALL_FILTER_VALUE)
  const [ruleKey, setRuleParam] = useUrlState('dcaRule', (raw) => rules.find((r) => r.ruleKey === raw)?.ruleKey ?? ALL_FILTER_VALUE)
  const setDirection = (v: string) => setDirectionParam(v === ALL_FILTER_VALUE ? null : v)
  const setRuleKey = (v: string) => setRuleParam(v === ALL_FILTER_VALUE ? null : v)
  const range = resolveRangeStrict(rangeType, customFrom, customTo) // null이면 커스텀 기간 미완성 — 조회 보류
  const { items, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = useDcaExecutionsQuery(
    strategyId,
    { ...range, direction: direction === ALL_FILTER_VALUE ? undefined : direction, ruleKey: ruleKey === ALL_FILTER_VALUE ? undefined : ruleKey, size: PAGE_SIZE },
    { enabled: range !== null },
  )
  // 커스텀 기간이 미완성이면 쿼리가 꺼져 키가 '전체' 기간과 같아지므로 캐시된 전체 목록을 보이지 않는다
  const rows = range ? items : []
  // 서버 필터라 원본 유무는 모른다 — 걸린 조건(방향·규칙 → 기간) 순으로 빈 결과를 설명한다
  const emptyMessage = direction !== ALL_FILTER_VALUE || ruleKey !== ALL_FILTER_VALUE
    ? '조건에 맞는 실행 이력이 없습니다.'
    : rangeType !== 'all' ? '해당 기간에 실행 이력이 없습니다.' : '아직 실행된 회차가 없습니다.'
  // 방향·주기·조건을 따로 그린다 — 삭제된 규칙은 응답의 방향만 남는다
  const directionBadge = (r: ExecutionItem) => (
    <Badge tone="none" size="sm" className={directionBadgeClass(r.direction)}>{labelOf('orderDirections', r.direction)}</Badge>
  )
  const scheduleCell = (r: ExecutionItem) => {
    const rule = rules.find((x) => x.ruleKey === r.ruleKey)
    return rule ? formatDcaSchedule(rule, labelOf('dcaFrequencies', rule.frequency)) : <span className="text-muted-foreground">삭제된 규칙</span>
  }
  const conditionCell = (r: ExecutionItem) => {
    const conditions = rules.find((x) => x.ruleKey === r.ruleKey)?.conditions ?? []
    return conditions.length === 0 ? '-' : conditions.map((c, i) => (
      <div key={i} className="not-first:mt-1">{formatDcaCondition(c, dcaIndicatorLabel(c.indicator, labelOf('dcaIndicators', c.indicator)), labelOf('dcaOperators', c.operator))}</div>
    ))
  }
  const statusBadge = (r: ExecutionItem) => (
    <Badge tone={r.status === 'ORDERED' ? 'none' : 'neutral'} size="sm" className={r.status === 'ORDERED' ? 'bg-info-bg text-info' : undefined}>{labelOf('dcaExecutionStatuses', r.status)}</Badge>
  )
  const quantityText = (r: ExecutionItem) => (r.quantity != null ? <OrderQuantity o={{ quantity: r.quantity, filledQuantity: r.order?.filledQuantity }} /> : '-')
  // 칸 이름이 '체결가'라 상태 라벨을 반복하지 않는다 — 체결가가 없을 때만 주문 상태를 보여 준다
  const fillPriceText = (r: ExecutionItem) => (!r.order ? '-' : r.order.filledPrice != null ? fmtMoney(r.order.filledPrice, 'USD') : labelOf('orderStatuses', r.order.status))
  const columns: DataListColumn<ExecutionItem>[] = [
    { key: 'direction', header: '방향', mobile: 'title', className: 'whitespace-nowrap', cell: directionBadge },
    { key: 'schedule', header: '주기', mobile: 'title', className: 'break-keep', cell: scheduleCell },
    { key: 'rule', header: '규칙', className: 'break-keep min-[1700px]:whitespace-nowrap', cell: conditionCell },
    { key: 'status', header: '상태', mobile: 'badge', className: 'whitespace-nowrap', cell: statusBadge },
    { key: 'quantity', header: '수량', numeric: true, className: 'break-keep', cell: quantityText },
    { key: 'fillPrice', header: '체결가', numeric: true, className: 'break-keep', cell: fillPriceText },
    // detail은 가변 길이 자유 텍스트라 최소 너비를 두고 낱말 단위로 줄바꿈한다
    {
      key: 'reason',
      header: '사유',
      className: 'min-w-15 break-keep',
      cell: (r) => (r.skipReason || r.detail) ? (
        <>
          {r.skipReason && <div>{labelOf('dcaSkipReasons', r.skipReason)}</div>}
          {r.detail && <div className="text-xs text-muted-foreground">{r.detail}</div>}
        </>
      ) : '-',
    },
  ]

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="space-y-2">
          <div className="flex items-center gap-2"><SectionTitle>회차별 실행 이력</SectionTitle><RefreshingStatus active={isPlaceholderData} /></div>
          <RangeFilterControls
            rangeType={rangeType}
            onRangeChange={setRangeType}
            customFrom={customFrom}
            customTo={customTo}
            onCustomFromChange={setCustomFrom}
            onCustomToChange={setCustomTo}
            extraFilters={<DcaExecutionFilters rules={rules} direction={direction} ruleKey={ruleKey} onDirectionChange={setDirection} onRuleKeyChange={setRuleKey} />}
          />
          <div className="lg:hidden">
            <DcaExecutionFilters rules={rules} direction={direction} ruleKey={ruleKey} onDirectionChange={setDirection} onRuleKeyChange={setRuleKey} />
          </div>
        </div>
      </div>
      <div aria-busy={isPlaceholderData}>
        {/* kista-api uq_dca_execution_strategy_trade_date(strategy_id, trade_date, rule_key)로 (전략, 거래일, 규칙)당 1건 보장 */}
        <DataList
          label="회차별 실행 이력"
          rows={rows}
          columns={columns}
          rowKey={(r) => `${r.kstTradeDate}-${r.ruleKey}`}
          isLoading={isLoading}
          isError={isError}
          error={error}
          errorMessage="실행 이력을 불러오지 못했습니다."
          empty={emptyMessage}
          groupBy={{ header: '날짜', key: (r) => fmtDate(r.kstTradeDate) }}
          loadMore={{ hasMore: hasNextPage, isFetching: isFetchingNextPage, isError: isFetchNextPageError, onLoadMore: fetchNextPage }}
          // PC 2단(xl)에서는 반 폭에 8열이 들어가도록 셀 여백·머리글 자간을 줄이고, 주기·규칙·사유(1400px 미만은 날짜도)는 낱말 단위로 줄바꿈한다
          tableClassName="xl:[&_td]:px-1 xl:[&_th]:px-1 xl:[&_th]:tracking-normal xl:max-[1400px]:[&_th[scope=rowgroup]]:whitespace-normal"
        />
      </div>
    </Surface>
  )
}
