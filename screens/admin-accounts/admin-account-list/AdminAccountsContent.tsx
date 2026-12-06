'use client'

import { $api } from '@shared/api/client'
import type { BrokerCode, StrategyType } from '@shared/lib/api-schema'
import { PAGE_SIZE, type PeriodQuery } from '@shared/lib/date-range'
import { useAdminAccountsQuery } from '@domains/admin/hooks/useAdminQueries'
import { userLabel } from '@domains/admin/model/userLabel'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SectionError } from '@shared/ui/SectionError'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { AdminAccountsFilterBar } from './AdminAccountsFilterBar'
import { AdminAccountsTable } from './AdminAccountsTable'

interface Props {
  period: PeriodQuery
  owner?: string
  broker?: string
  strategyType?: string
}

// URL의 owner는 서버가 UUID로 파싱하고 broker·strategyType은 enum이라, 형식이 틀린 값은 400이 나므로 버린다
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function AdminAccountsContent({ period, owner, broker: brokerParam, strategyType: strategyTypeParam }: Props) {
  const { meta } = useMeta()
  // 필터 드롭다운 후보 — 가입일 내림차순 첫 200명(서버 size 상한).
  // ponytail: 첫 페이지만 — 사용자가 200명을 넘으면 검색형 선택으로 바꾼다
  const usersQuery = $api.useQuery('get', '/api/admin/users', { params: { query: { size: 200 } } })
  const owners = (usersQuery.data?.items ?? []).map((user) => ({ userId: user.id, label: userLabel(user.nickname, user.id) }))
  const validOwner = owner && UUID.test(owner) ? owner : undefined
  // 후보(첫 200명) 밖 사용자의 링크도 select 라벨이 비지 않게 값 자체를 항목으로 둔다
  const ownerOptions = validOwner && !owners.some((o) => o.userId === validOwner) ? [...owners, { userId: validOwner, label: validOwner }] : owners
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
