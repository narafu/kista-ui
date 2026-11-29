'use client'

import { useState } from 'react'
import {
  useAdminAccountsByUserQuery,
  useAdminStrategiesByAccountQuery,
  useAdminTradesQuery,
  useAdminUserOptionsQuery,
  useUpdateAdminStrategyStatusMutation,
  userLabel,
} from '@entities/admin'
import { SectionError } from '@shared/ui/SectionError'
import { EmptyState } from '@shared/ui/EmptyState'
import { PageSizeSelector } from '@shared/ui/PageSizeSelector'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { AdminTradeFilterPanel } from './AdminTradeFilterPanel'
import { AdminTradesFeedback } from './AdminTradesFeedback'
import { AdminTradesTable } from './AdminTradesTable'
import { SectionTitle } from '@shared/ui/SectionTitle'

interface Props {
  from?: string
  to?: string
  size: number
}

function uniqBy<T>(items: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = getKey(item)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function AdminTradesWorkbench({ from, to, size }: Props) {
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedBroker, setSelectedBroker] = useState('')
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [selectedStrategyId, setSelectedStrategyId] = useState('')

  const userOptionsQuery = useAdminUserOptionsQuery()
  const accountsQuery = useAdminAccountsByUserQuery(selectedUserId)
  const strategiesQuery = useAdminStrategiesByAccountQuery(selectedAccountId)
  const statusMutation = useUpdateAdminStrategyStatusMutation()
  const {
    items: trades, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage,
  } = useAdminTradesQuery({
    from,
    to,
    userId: selectedUserId || undefined,
    accountId: selectedAccountId || undefined,
    strategyId: selectedStrategyId || undefined,
    size,
  })

  const accounts = accountsQuery.data ?? []
  const strategies = strategiesQuery.data ?? []

  // 계좌/전략 조회 실패는 toast가 아니라 이 인라인 배너(AdminTradesFeedback)로 표시한다 — 운영 개입 화면이라 고정 배너가 낫다
  const actionError =
    (selectedUserId && accountsQuery.isError ? '계좌 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' : null)
    ?? (strategiesQuery.isError ? '전략 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' : null)

  const userOptions = (userOptionsQuery.data ?? []).map((user) => ({ id: user.id, label: userLabel(user.nickname, user.id) }))
  const brokerOptions = uniqBy(
    accounts.flatMap((account) => (account.broker ? [account.broker] : [])),
    (broker) => broker,
  )
  const filteredAccounts = selectedBroker
    ? accounts.filter((account) => account.broker === selectedBroker)
    : []
  const selectedStrategy = strategies.find((strategy) => strategy.id === selectedStrategyId) ?? null
  const filtered = !!selectedUserId

  function handleUserChange(userId: string) {
    setSelectedUserId(userId)
    setSelectedBroker('')
    setSelectedAccountId('')
    setSelectedStrategyId('')
  }

  function handleBrokerChange(broker: string) {
    setSelectedBroker(broker)
    setSelectedAccountId('')
    setSelectedStrategyId('')
  }

  function handleAccountChange(accountId: string) {
    setSelectedAccountId(accountId)
    setSelectedStrategyId('')
  }

  function handleStrategyChange(strategyId: string) {
    setSelectedStrategyId(strategyId)
  }

  function handleStrategyStatusToggle() {
    if (!selectedAccountId || !selectedStrategy) return
    const nextStatus = selectedStrategy.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    // 실패 토스트는 mutation 훅의 onError가 띄운다 — 여기서 배너를 또 띄우면 중복이다
    statusMutation.mutate({ accountId: selectedAccountId, strategyId: selectedStrategy.id, status: nextStatus })
  }

  return (
    <div className="space-y-4">
      <AdminTradeFilterPanel
        users={userOptions}
        brokers={brokerOptions}
        accounts={filteredAccounts}
        strategies={strategies}
        selectedStrategy={selectedStrategy}
        selectedUserId={selectedUserId}
        selectedBroker={selectedBroker}
        selectedAccountId={selectedAccountId}
        selectedStrategyId={selectedStrategyId}
        strategyStatusPending={statusMutation.isPending}
        onUserChange={handleUserChange}
        onBrokerChange={handleBrokerChange}
        onAccountChange={handleAccountChange}
        onStrategyChange={handleStrategyChange}
        onStrategyStatusToggle={handleStrategyStatusToggle}
      />

      <AdminTradesFeedback actionError={actionError} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <SectionTitle>거래 내역</SectionTitle>
          <RefreshingStatus active={isPlaceholderData} />
        </div>
        <PageSizeSelector value={String(size)} />
      </div>

      <div aria-busy={isPlaceholderData}>
        {isError ? (
          <SectionError message="거래 내역을 불러오지 못했습니다." />
        ) : isLoading ? (
          <LoadingRow />
        ) : trades.length === 0 ? (
          <EmptyState message={filtered ? '조건에 맞는 거래 내역이 없습니다.' : '거래 내역이 없습니다.'} />
        ) : (
          <>
            <AdminTradesTable trades={trades} />
            <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
          </>
        )}
      </div>
    </div>
  )
}
