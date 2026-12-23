'use client'

import type { BrokerCode, StrategyType } from '@shared/lib/api-schema'
import { PAGE_SIZE, type PeriodQuery } from '@shared/lib/date-range'
import { useAdminAccountsQuery } from '@domains/admin/hooks/useAdminQueries'
import { useAdminUserOptions } from '@domains/admin/hooks/useAdminUserOptions'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SectionError } from '@shared/ui/SectionError'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { isUuid } from '@shared/lib/utils'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { AdminAccountsFilterBar } from './AdminAccountsFilterBar'
import { AdminAccountsTable } from './AdminAccountsTable'

interface Props {
  period: PeriodQuery
}

export function AdminAccountsContent({ period }: Props) {
  const { meta } = useMeta()
  // 필터는 URL에 둔다(useUrlState — 서버 페이지를 다시 그리지 않는다). owner는 서버가 UUID로 파싱하고 broker·strategyType은 enum이라,
  // 형식이 틀린 값은 400이 나므로 버린다. meta 목록에 있는 값만 통과시키므로 enum 좁힘은 안전하다
  const [validOwner, setOwner] = useUrlState('owner', (raw) => (isUuid(raw) ? raw : undefined))
  const [broker, setBroker] = useUrlState('broker', (raw) => (meta.brokers.some((b) => b.code === raw) ? (raw as BrokerCode) : undefined))
  const [strategyType, setStrategyType] = useUrlState('strategyType', (raw) =>
    meta.strategyTypes.some((t) => t.code === raw) ? (raw as StrategyType) : undefined)
  const ownerOptions = useAdminUserOptions(validOwner)

  const { items, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminAccountsQuery({ ...period, userId: validOwner, broker, strategyType, size: PAGE_SIZE })

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <AdminAccountsFilterBar
          owners={ownerOptions}
          owner={validOwner}
          broker={broker}
          strategyType={strategyType}
          onChange={(key, value) => {
            if (key === 'owner') setOwner(value)
            else if (key === 'broker') setBroker(value)
            else setStrategyType(value)
          }}
        />
        <RefreshingStatus active={isPlaceholderData} />
      </div>

      <div aria-busy={isPlaceholderData}>
        {isError ? (
          <SectionError message="계좌 목록을 불러오지 못했습니다." error={error} />
        ) : isLoading ? (
          <LoadingRow />
        ) : items.length === 0 ? (
          <EmptyState message={validOwner || broker || strategyType ? '조건에 맞는 계좌가 없습니다.' : '등록된 계좌가 없습니다.'} />
        ) : (
          <>
            <AdminAccountsTable accounts={items} />
            <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
          </>
        )}
      </div>
    </>
  )
}
