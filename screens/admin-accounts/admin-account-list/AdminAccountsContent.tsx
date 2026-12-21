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
import { AdminAccountsFilterBar } from './AdminAccountsFilterBar'
import { AdminAccountsTable } from './AdminAccountsTable'

interface Props {
  period: PeriodQuery
  owner?: string
  broker?: string
  strategyType?: string
}

export function AdminAccountsContent({ period, owner, broker: brokerParam, strategyType: strategyTypeParam }: Props) {
  const { meta } = useMeta()
  // URL의 owner는 서버가 UUID로 파싱하고 broker·strategyType은 enum이라, 형식이 틀린 값은 400이 나므로 버린다
  const validOwner = isUuid(owner) ? owner : undefined
  const ownerOptions = useAdminUserOptions(validOwner)
  // meta 목록에 있는 값만 통과시키므로 enum 좁힘은 안전하다
  const broker = meta.brokers.some((b) => b.code === brokerParam) ? (brokerParam as BrokerCode) : undefined
  const strategyType = meta.strategyTypes.some((t) => t.code === strategyTypeParam) ? (strategyTypeParam as StrategyType) : undefined

  const { items, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminAccountsQuery({ ...period, userId: validOwner, broker, strategyType, size: PAGE_SIZE })

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <AdminAccountsFilterBar owners={ownerOptions} owner={validOwner} broker={broker} strategyType={strategyType} />
        <RefreshingStatus active={isPlaceholderData} />
      </div>

      <div aria-busy={isPlaceholderData}>
        {isError ? (
          <SectionError message="계좌 목록을 불러오지 못했습니다." />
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
