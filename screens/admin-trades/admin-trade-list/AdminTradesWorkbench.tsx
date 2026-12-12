'use client'

import { useState } from 'react'
import { $api } from '@shared/api/client'
import { useAdminTradesQuery } from '@domains/admin/hooks/useAdminQueries'
import { userLabel } from '@domains/admin/model/userLabel'
import { SectionError } from '@shared/ui/SectionError'
import { EmptyState } from '@shared/ui/EmptyState'
import { PAGE_SIZE, type PeriodQuery } from '@shared/lib/date-range'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { AdminTradeFilterPanel } from './AdminTradeFilterPanel'
import { AdminTradesTable } from './AdminTradesTable'
import { SectionTitle } from '@shared/ui/SectionTitle'
import type { OrderDirection, OrderStatus } from '@shared/lib/api-schema'

interface Props {
  period: PeriodQuery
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

export function AdminTradesWorkbench({ period }: Props) {
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedBroker, setSelectedBroker] = useState('')
  const [selectedAccountId, setSelectedAccountId] = useState('')
  const [selectedStrategyId, setSelectedStrategyId] = useState('')
  // 방향·상태는 사용자 체인과 독립된 주문 조건 — undefined면 전체
  const [selectedDirection, setSelectedDirection] = useState<OrderDirection | undefined>(undefined)
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | undefined>(undefined)

  // 필터 드롭다운 후보 — 가입일 내림차순 첫 200명(서버 size 상한).
  // ponytail: 첫 페이지만 — 사용자가 200명을 넘으면 검색형 선택으로 바꾼다
  const userOptionsQuery = $api.useQuery('get', '/api/admin/users', { params: { query: { size: 200 } } })
  // 사용자 선택 → 계좌 → 전략 순으로 이어지는 드롭다운 체인. enabled로 선행 선택이 비었을 때 조회 자체를 막는다
  const accountsQuery = $api.useQuery(
    'get', '/api/admin/users/{userId}/accounts',
    { params: { path: { userId: selectedUserId } } },
    { enabled: !!selectedUserId },
  )
  const strategiesQuery = $api.useQuery(
    'get', '/api/admin/accounts/{accountId}/strategies',
    { params: { path: { accountId: selectedAccountId } } },
    { enabled: !!selectedAccountId },
  )
  // 계좌 현황 목록도 계좌별 전략 상태 배지를 싣는다 — 전역 규칙(/api/admin/accounts)이 둘 다 다시 받는다
  const statusMutation = $api.useMutation('patch', '/api/admin/accounts/{accountId}/strategies/{strategyId}/status')
  const {
    items: trades, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage,
  } = useAdminTradesQuery({
    ...period,
    userId: selectedUserId || undefined,
    accountId: selectedAccountId || undefined,
    strategyId: selectedStrategyId || undefined,
    direction: selectedDirection,
    status: selectedStatus,
    size: PAGE_SIZE,
  })

  const accounts = accountsQuery.data?.items ?? []
  const strategies = strategiesQuery.data?.items ?? []

  // 계좌/전략 조회 실패는 toast가 아니라 이 인라인 배너(AdminTradesFeedback)로 표시한다 — 운영 개입 화면이라 고정 배너가 낫다
  const actionError =
    (selectedUserId && accountsQuery.isError ? '계좌 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' : null)
    ?? (strategiesQuery.isError ? '전략 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' : null)

  const userOptions = (userOptionsQuery.data?.items ?? []).map((user) => ({ id: user.id, label: userLabel(user.nickname, user.id) }))
  const brokerOptions = uniqBy(
    accounts.flatMap((account) => (account.broker ? [account.broker] : [])),
    (broker) => broker,
  )
  const filteredAccounts = selectedBroker
    ? accounts.filter((account) => account.broker === selectedBroker)
    : []
  const selectedStrategy = strategies.find((strategy) => strategy.id === selectedStrategyId) ?? null
  const filtered = !!selectedUserId || !!selectedDirection || !!selectedStatus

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
    // 실패 토스트는 전역 MutationCache가 띄운다 — 여기서 배너를 또 띄우면 중복이다
    statusMutation.mutate({ params: { path: { accountId: selectedAccountId, strategyId: selectedStrategy.id } }, body: { status: nextStatus } })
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
        selectedDirection={selectedDirection}
        selectedStatus={selectedStatus}
        strategyStatusPending={statusMutation.isPending}
        onUserChange={handleUserChange}
        onBrokerChange={handleBrokerChange}
        onAccountChange={handleAccountChange}
        onStrategyChange={handleStrategyChange}
        onDirectionChange={setSelectedDirection}
        onStatusChange={setSelectedStatus}
        onStrategyStatusToggle={handleStrategyStatusToggle}
      />

      <AdminTradesFeedback actionError={actionError} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <SectionTitle>거래 내역</SectionTitle>
          <RefreshingStatus active={isPlaceholderData} />
        </div>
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

interface AdminTradesFeedbackProps {
  actionError: string | null
}

function AdminTradesFeedback({ actionError }: AdminTradesFeedbackProps) {
  return actionError ? (
    <section
      role="alert"
      className="rounded-xl border border-status-error-border bg-status-error-bg p-4 text-status-error"
      aria-label="조회 오류"
    >
      <p className="text-sm font-medium">{actionError}</p>
    </section>
  ) : null
}
