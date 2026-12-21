'use client'

import { $api } from '@shared/api/client'
import { useAdminTradesQuery } from '@domains/admin/hooks/useAdminQueries'
import { useAdminUserOptions } from '@domains/admin/hooks/useAdminUserOptions'
import { SectionError } from '@shared/ui/SectionError'
import { EmptyState } from '@shared/ui/EmptyState'
import { PAGE_SIZE, type PeriodQuery } from '@shared/lib/date-range'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { AdminTradeFilterPanel, adminAccountLabel, type AdminTradeFilters } from './AdminTradeFilterPanel'
import { StrategyStatusControl } from './StrategyStatusControl'
import { AdminTradesTable } from './AdminTradesTable'
import { SectionTitle } from '@shared/ui/SectionTitle'
import type { OrderDirection, OrderStatus } from '@shared/lib/api-schema'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { isUuid } from '@shared/lib/utils'

interface Props {
  period: PeriodQuery
}

export function AdminTradesWorkbench({ period }: Props) {
  const { meta, labelOf } = useMeta()
  // 필터는 URL에 둔다(계좌 현황의 전략 링크가 세 값을 채워 들어온다). 형식이 틀린 값은 서버가 400을 내므로 빈 값으로 본다
  // — id는 UUID 형식, 방향·상태는 메타 목록에 있는 값만 받는다
  const [selectedUserId, setUserParam] = useUrlState('user', (raw) => (isUuid(raw) ? raw : ''))
  const [selectedAccountId, setAccountParam] = useUrlState('account', (raw) => (isUuid(raw) ? raw : ''))
  const [selectedStrategyId, setStrategyParam] = useUrlState('strategy', (raw) => (isUuid(raw) ? raw : ''))
  // 방향·상태는 사용자 체인과 독립된 주문 조건 — undefined면 전체
  const [selectedDirection, setDirectionParam] = useUrlState('direction', (raw) =>
    (meta.orderDirections ?? []).some((i) => i.code === raw) ? (raw as OrderDirection) : undefined)
  const [selectedStatus, setStatusParam] = useUrlState('status', (raw) =>
    (meta.orderStatuses ?? []).some((i) => i.code === raw) ? (raw as OrderStatus) : undefined)

  const userOptions = useAdminUserOptions(selectedUserId || undefined)
  // 사용자 선택 → 계좌 → 전략 순으로 이어지는 드롭다운 체인. 계좌 응답이 계좌별 전략 목록을 함께 준다
  const accountsQuery = $api.useQuery(
    'get', '/api/admin/users/{userId}/accounts',
    { params: { path: { userId: selectedUserId } } },
    { enabled: !!selectedUserId },
  )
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
  const strategies = accounts.find((account) => account.id === selectedAccountId)?.strategies ?? []

  // 계좌 조회 실패는 toast가 아니라 이 인라인 배너(AdminTradesFeedback)로 표시한다 — 운영 개입 화면이라 고정 배너가 낫다
  const actionError = selectedUserId && accountsQuery.isError ? '계좌 목록을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.' : null
  const selectedStrategy = strategies.find((strategy) => strategy.id === selectedStrategyId) ?? null
  const filtered = !!selectedUserId || !!selectedDirection || !!selectedStatus

  const filters: AdminTradeFilters = {
    userId: selectedUserId, accountId: selectedAccountId, strategyId: selectedStrategyId, direction: selectedDirection, status: selectedStatus,
  }
  const selectedAccount = accounts.find((account) => account.id === selectedAccountId)

  // 상위 필터를 바꾸면 하위 필터를 비운다(사용자 → 계좌 → 전략). 증권사는 거래 조회 조건이 아니라 계좌 이름에 붙여 구분한다.
  // 방향·상태는 사용자 체인과 독립이라 남긴다
  function handleFilterChange(patch: Partial<AdminTradeFilters>) {
    if ('userId' in patch) {
      setUserParam(patch.userId || null)
      setAccountParam(null)
      setStrategyParam(null)
    }
    if ('accountId' in patch) {
      setAccountParam(patch.accountId || null)
      setStrategyParam(null)
    }
    if ('strategyId' in patch) setStrategyParam(patch.strategyId || null)
    if ('direction' in patch) setDirectionParam(patch.direction ?? null)
    if ('status' in patch) setStatusParam(patch.status ?? null)
  }

  return (
    <div className="space-y-4">
      <AdminTradeFilterPanel users={userOptions} accounts={accounts} strategies={strategies} filters={filters} onChange={handleFilterChange}>
        {selectedStrategy && selectedAccount && (
          <StrategyStatusControl
            accountId={selectedAccount.id}
            strategy={selectedStrategy}
            userLabel={userOptions.find((user) => user.id === selectedUserId)?.label ?? selectedUserId}
            accountLabel={adminAccountLabel(selectedAccount, (code) => labelOf('brokers', code))}
          />
        )}
      </AdminTradeFilterPanel>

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
