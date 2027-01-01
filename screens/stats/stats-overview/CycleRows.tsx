import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@shared/ui/Badge'
import { Amount } from '@shared/ui/Amount'
import { DataList, type DataListColumn } from '@shared/ui/data-list/DataList'
import type { LoadMore } from '@shared/ui/data-list/LoadMoreButton'
import { cn } from '@shared/lib/utils'
import { roundMoney } from '@shared/lib/format/money'
import { fmtSignedPercent } from '@shared/lib/format/number'
import { fmtDate } from '@shared/lib/format/date'
import { pnlTextClass } from '@shared/lib/format/pnl'
import type { CyclePerformance } from '@domains/stats/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { Account } from '@domains/account/model/types'

interface Props {
  cycles: CyclePerformance[]
  accountsById: Map<string, Account>
}

function pnlClass(value: number | null | undefined) {
  return cn('tabular-nums', value != null ? pnlTextClass(value) : 'text-muted-foreground')
}

// 금액 색은 표시 단위로 반올림한 값으로 정한다 — "+0원"이 음수 색으로 보이지 않게. 금액 단위는 행의 계좌 통화
function pnlMoneyClass({ pnl, currency }: CyclePerformance) {
  return pnlClass(pnl == null ? pnl : roundMoney(pnl, currency))
}

// 날짜 안에서는 줄을 바꾸지 않는다 — PC 반쪽 폭에서도 "~" 앞뒤로만 나뉜다
function Period({ cycle }: { cycle: CyclePerformance }) {
  return (
    <>
      <span className="whitespace-nowrap">{fmtDate(cycle.startDate)} ~</span>{' '}
      <span className="whitespace-nowrap">{cycle.endDate ? fmtDate(cycle.endDate) : '진행 중'}</span>
    </>
  )
}

interface FilterSelectProps {
  items: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  triggerClassName: string
}

export function FilterSelect({ items, value, onChange, ariaLabel, triggerClassName }: FilterSelectProps) {
  return (
    <Select items={items} value={value} onValueChange={(next) => { if (next) onChange(next) }}>
      <SelectTrigger size="compact" aria-label={ariaLabel} className={triggerClassName}><SelectValue /></SelectTrigger>
      <SelectContent>
        {items.map(({ value: itemValue, label }) => <SelectItem key={itemValue} value={itemValue}>{label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

interface BodyProps extends Props {
  isLoading: boolean
  isError: boolean
  error: unknown
  empty: string
  loadMore: LoadMore
}

export function CycleListBody({ cycles, accountsById, isLoading, isError, error, empty, loadMore }: BodyProps) {
  const { labelOf } = useMeta()
  const columns: DataListColumn<CyclePerformance>[] = [
    {
      key: 'account',
      header: '계좌',
      cell: (c) => {
        const nickname = accountsById.get(c.accountId)?.nickname
        return nickname ? <Badge tone="neutral" size="sm" overflow="truncate">{nickname}</Badge> : <span className="text-muted-foreground">-</span>
      },
    },
    { key: 'strategy', header: '전략', mobile: 'badge', cell: (c) => <Badge tone="brand" size="sm">{labelOf('strategyTypes', c.strategyType)}</Badge> },
    { key: 'ticker', header: '종목', mobile: 'title', className: 'font-medium tabular-nums', cell: (c) => c.ticker ?? '-' },
    { key: 'period', header: '기간', className: 'text-muted-foreground', cell: (c) => <Period cycle={c} /> },
    { key: 'pnl', header: '손익', numeric: true, className: pnlMoneyClass, cell: (c) => <Amount value={c.pnl} currency={c.currency} signed /> },
    { key: 'returnRate', header: '수익률', numeric: true, className: (c) => pnlClass(c.returnRate), cell: (c) => fmtSignedPercent(c.returnRate) },
  ]
  return (
    <DataList
      label="사이클 성과"
      rows={cycles}
      columns={columns}
      rowKey={(c) => c.cycleId}
      isLoading={isLoading}
      isError={isError}
      error={error}
      errorMessage="사이클 성과를 불러오지 못했습니다."
      empty={empty}
      loadMore={loadMore}
    />
  )
}
