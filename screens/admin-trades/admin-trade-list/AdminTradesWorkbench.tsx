'use client'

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
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { isUuid } from '@shared/lib/utils'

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
  const { meta } = useMeta()
  // 필터는 URL에 둔다(계좌 현황의 전략 링크가 네 값을 채워 들어온다). 형식이 틀린 값은 서버가 400을 내므로 빈 값으로 본다
  // — id는 UUID 형식, 증권사·방향·상태는 메타 목록에 있는 값만 받는다
  const [selectedUserId, setUserParam] = useUrlState('user', (raw) => (isUuid(raw) ? raw : ''))
  const [selectedBroker, setBrokerParam] = useUrlState('broker', (raw) => (raw && meta.brokers.some((b) => b.code === raw) ? raw : ''))
  const [selectedAccountId, setAccountParam] = useUrlState('account', (raw) => (isUuid(raw) ? raw : ''))
  const [selectedStrategyId, setStrategyParam] = useUrlState('strategy', (raw) => (isUuid(raw) ? raw : ''))
  // 방향·상태는 사용자 체인과 독립된 주문 조건 — undefined면 전체
  const [selectedDirection, setDirectionParam] = useUrlState('direction', (raw) =>
    (meta.orderDirections ?? []).some((i) => i.code === raw) ? (raw as OrderDirection) : undefined)
  const [selectedStatus, setStatusParam] = useUrlState('status', (raw) =>
    (meta.orderStatuses ?? []).some((i) => i.code === raw) ? (raw as OrderStatus) : undefined)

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

  const users = (userOptionsQuery.data?.items ?? []).map((user) => ({ id: user.id, label: userLabel(user.nickname, user.id) }))
  // 후보(첫 200명) 밖 사용자의 링크도 select 라벨이 비지 않게 값 자체를 항목으로 둔다
  const userOptions = selectedUserId && !users.some((u) => u.id === selectedUserId) ? [...users, { id: selectedUserId, label: selectedUserId }] : users
  const brokerOptions = uniqBy(
    accounts.flatMap((account) => (account.broker ? [account.broker] : [])),
    (broker) => broker,
  )
  const filteredAccounts = selectedBroker
    ? accounts.filter((account) => account.broker === selectedBroker)
    : []
  const selectedStrategy = strategies.find((strategy) => strategy.id === selectedStrategyId) ?? null
  const filtered = !!selectedUserId || !!selectedDirection || !!selectedStatus

  // 상위 필터를 바꾸면 하위 필터를 비운다(사용자 → 증권사 → 계좌 → 전략)
  function handleUserChange(userId: string) {
    setUserParam(userId)
    setBrokerParam(null)
    setAccountParam(null)
    setStrategyParam(null)
  }

  function handleBrokerChange(broker: string) {
    setBrokerParam(broker)
    setAccountParam(null)
    setStrategyParam(null)
  }

  function handleAccountChange(accountId: string) {
    setAccountParam(accountId)
    setStrategyParam(null)
  }

  function handleStrategyChange(strategyId: string) {
    setStrategyParam(strategyId)
  }

  function handleStrategyStatusToggle(done: () => void) {
    if (!selectedAccountId || !selectedStrategy || selectedStrategy.status === 'ARCHIVED') return
    const nextStatus = selectedStrategy.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    // 실패 토스트는 전역 MutationCache가 띄운다 — 여기서 배너를 또 띄우면 중복이다
    statusMutation.mutate({ params: { path: { accountId: selectedAccountId, strategyId: selectedStrategy.id } }, body: { status: nextStatus } }, { onSuccess: done })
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
        onDirectionChange={(direction) => setDirectionParam(direction ?? null)}
        onStatusChange={(status) => setStatusParam(status ?? null)}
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
