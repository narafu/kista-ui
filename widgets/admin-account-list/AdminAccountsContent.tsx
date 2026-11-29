'use client'

import { useAdminAccountsQuery, useAdminUserOptionsQuery, userLabel } from '@entities/admin'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SectionError } from '@shared/ui/SectionError'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { useMeta } from '@entities/meta'
import { AdminAccountsFilterBar } from './AdminAccountsFilterBar'
import { AdminAccountsTable } from './AdminAccountsTable'

interface Props {
  from?: string
  to?: string
  owner?: string
  broker?: string
  strategyType?: string
  size: number
}

// URL의 owner는 서버가 UUID로 파싱하고 broker·strategyType은 enum이라, 형식이 틀린 값은 400이 나므로 버린다
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function AdminAccountsContent({ from, to, owner, broker: brokerParam, strategyType: strategyTypeParam, size }: Props) {
  const { meta } = useMeta()
  const usersQuery = useAdminUserOptionsQuery()
  const owners = (usersQuery.data ?? []).map((user) => ({ userId: user.id, label: userLabel(user.nickname, user.id) }))
  const validOwner = owner && UUID.test(owner) ? owner : undefined
  // 후보(첫 200명) 밖 사용자의 링크도 select 라벨이 비지 않게 값 자체를 항목으로 둔다
  const ownerOptions = validOwner && !owners.some((o) => o.userId === validOwner) ? [...owners, { userId: validOwner, label: validOwner }] : owners
  const broker = meta.brokers.some((b) => b.code === brokerParam) ? brokerParam : undefined
  const strategyType = meta.strategyTypes.some((t) => t.code === strategyTypeParam) ? strategyTypeParam : undefined

  const { items, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminAccountsQuery({ from, to, userId: validOwner, broker, strategyType, size })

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
