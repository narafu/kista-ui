'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useStatsCyclesQuery } from '@domains/stats/hooks/useStatsQueries'
import { type CycleStatusFilter } from '@domains/stats/model/types'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { $api } from '@shared/api/client'
import { useMemo, useState } from 'react'
import { PAGE_SIZE } from '@shared/lib/date-range'
import { Badge } from '@shared/ui/Badge'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { ArchivedStrategies } from './ArchivedStrategies'
import { CycleListBody, FilterSelect } from './CycleRows'

const ALL = 'ALL'

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: '진행 중' },
  { value: 'CLOSED', label: '종료' },
  { value: ALL, label: '전체 상태' },
]

interface Props {
  typeFilter?: string
}

export function CyclePerformanceList({ typeFilter }: Props) {
  const { labelOf } = useMeta()
  const [selectedAccountId, setAccountId] = useState(ALL)
  const [selectedTicker, setTicker] = useState(ALL)
  const [status, setStatus] = useState('ACTIVE')
  const accountsQuery = useAccountsQuery()
  const strategiesQuery = $api.useQuery('get', '/api/trading-cycles', { params: { query: { includeArchived: true } } })
  const strategies = strategiesQuery.data?.items
  const accountsById = useMemo(
    () => new Map(accountsQuery.data?.map((account) => [account.id, account]) ?? []),
    [accountsQuery.data],
  )
  const accountOptions = useMemo(
    () => [{ value: ALL, label: '전체 계좌' }, ...(accountsQuery.data ?? [])
      .map((account) => ({ value: account.id, label: account.nickname }))],
    [accountsQuery.data],
  )
  // 보관 전략의 성과도 통계에 남으므로 보관 포함 목록으로 종목 선택지를 만든다. 삭제된 전략의 사이클은 서버 통계에서 제외된다
  const tickerOptions = useMemo(
    () => [{ value: ALL, label: '전체 종목' }, ...[...new Set(strategies?.map((strategy) => strategy.ticker))].sort().map((value) => ({ value, label: value }))],
    [strategies],
  )
  // 선택했던 계좌·종목이 삭제돼 선택지에서 사라지면 전체로 되돌린다 — 선택지 데이터가 없는(로딩) 동안엔 판단을 보류한다
  const accountId = !accountsQuery.data || accountOptions.some((option) => option.value === selectedAccountId) ? selectedAccountId : ALL
  const ticker = !strategies || tickerOptions.some((option) => option.value === selectedTicker) ? selectedTicker : ALL
  const archivedStrategies = useMemo(
    () => (strategies ?? []).filter((strategy) => strategy.status === 'ARCHIVED' && (!typeFilter || strategy.type === typeFilter) && (accountId === ALL || strategy.accountId === accountId) && (ticker === ALL || strategy.ticker === ticker)),
    [strategies, typeFilter, accountId, ticker],
  )
  const filtered = accountId !== ALL || ticker !== ALL || status !== ALL
  const { items, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = useStatsCyclesQuery({
    type: typeFilter,
    accountId: accountId === ALL ? undefined : accountId,
    ticker: ticker === ALL ? undefined : ticker,
    status: status === ALL ? undefined : (status as CycleStatusFilter),
    size: PAGE_SIZE,
  })

  return (
    <div className="space-y-4">
      <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
        <div className="flex flex-row flex-wrap items-center justify-between gap-2 px-4 pb-3">
          <div className="flex items-center gap-2">
            <SectionTitle>사이클 성과</SectionTitle>
            {/* 전략 타입 필터는 자산 추이 카드 헤더에 있지만 이 목록에도 걸린다 — 적용 중임을 여기서도 보여준다 */}
            {typeFilter && <Badge tone="brand" size="sm">{labelOf('strategyTypes', typeFilter)}</Badge>}
            <RefreshingStatus active={isPlaceholderData} />
          </div>
          <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto">
            <FilterSelect items={STATUS_OPTIONS} value={status} onChange={setStatus} ariaLabel="상태" triggerClassName="w-full max-sm:px-1.5 sm:w-28" />
            <FilterSelect items={accountOptions} value={accountId} onChange={setAccountId} ariaLabel="계좌" triggerClassName="w-full max-sm:px-1.5 sm:w-32" />
            <FilterSelect items={tickerOptions} value={ticker} onChange={setTicker} ariaLabel="종목" triggerClassName="w-full max-sm:px-1.5 sm:w-28" />
          </div>
        </div>
        <div aria-busy={isPlaceholderData}>
          <CycleListBody
            isLoading={isLoading}
            isError={isError}
            error={error}
            cycles={items}
            accountsById={accountsById}
            filtered={filtered}
            loadMore={{ hasMore: hasNextPage, isFetching: isFetchingNextPage, isError: isFetchNextPageError, onLoadMore: fetchNextPage }}
          />
          {/* 요약·추이·전략 유형 비교는 모의계좌를 빼고 집계하므로, 이 목록과 숫자가 어긋나는 이유를 알린다 */}
          <p className="border-t px-4 py-3 text-xs text-muted-foreground">
            모의계좌 사이클도 포함합니다. 요약·추이·전략 유형 비교는 모의계좌를 제외합니다.
          </p>
        </div>
      </Surface>
      <ArchivedStrategies strategies={archivedStrategies} accountsById={accountsById} />
    </div>
  )
}
