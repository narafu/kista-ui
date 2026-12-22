'use client'

import { useAdminUsersQuery } from '@domains/admin/hooks/useAdminQueries'
import { userLabel } from '@domains/admin/model/userLabel'
import type { AdminUsersQueryParams } from '@domains/admin/model/types'
import { ApproveRejectButtons } from '@domains/admin/approve-reject/ApproveRejectButtons'
import { ChangeRoleButton } from '@domains/admin/change-role/ChangeRoleButton'
import { WithdrawUserButton } from '@domains/admin/withdraw-user/WithdrawUserButton'
import { fmtDate } from '@shared/lib/format'
import { PAGE_SIZE } from '@shared/lib/date-range'
import { cn } from '@shared/lib/utils'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SectionError } from '@shared/ui/SectionError'
import { TableHeadCell, evenColumnsClass } from '@shared/ui/TableHeadCell'
import { Badge } from '@shared/ui/Badge'
import { USER_STATUS_TONE } from '@domains/user/model/status'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { TableDataCell } from '@shared/ui/TableDataCell'

interface Props {
  currentUserId: string | null
  filterBar?: React.ReactNode
  queryParams?: AdminUsersQueryParams
}

// 승인 전·반려 사용자를 관리자로 올리면 승인되는 순간 바로 관리자가 되므로 승인된 사용자만 역할을 바꾼다
function roleChangeBlockedReason(user: { id: string; status: string }, currentUserId: string | null): string | undefined {
  if (user.id === currentUserId) return '자신의 역할은 변경할 수 없습니다'
  if (user.status !== 'ACTIVE') return '승인된 사용자만 역할을 바꿀 수 있습니다'
  return undefined
}

export function AdminUsersTable({ currentUserId, filterBar, queryParams }: Props) {
  const { items: users, isLoading, isError, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminUsersQuery({ range: queryParams?.range, from: queryParams?.from, to: queryParams?.to, status: queryParams?.status, size: PAGE_SIZE })
  const { labelOf } = useMeta()

  if (isError) return <SectionError message="사용자 목록을 불러오지 못했습니다." />
  if (isLoading) return <LoadingRow />

  // 기간·상태 필터로 0건이 되어도 필터바는 남겨 사용자가 범위를 바꿔 복구할 수 있게 한다
  if (users.length === 0) {
    const filtered = (!!queryParams?.range && queryParams.range !== 'ALL') || !!queryParams?.from || !!queryParams?.to || !!queryParams?.status
    return (
      <div className="space-y-4">
        {filterBar}
        <EmptyState message={filtered ? '조건에 맞는 사용자가 없습니다.' : '등록된 사용자가 없습니다.'} />
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>{filterBar}</div>
        <RefreshingStatus active={isPlaceholderData} />
      </div>

      <div className="rounded-xl border border-border overflow-x-auto scroll-cue-x" role="region" aria-label="사용자 목록" aria-busy={isPlaceholderData} tabIndex={0}>
        <table className={cn('min-w-[720px] w-full text-sm', evenColumnsClass(4))}>
          <thead className="bg-muted/50">
            <tr>
              <TableHeadCell className="whitespace-nowrap">닉네임</TableHeadCell>
              <TableHeadCell className="whitespace-nowrap">상태</TableHeadCell>
              <TableHeadCell className="whitespace-nowrap">역할</TableHeadCell>
              <TableHeadCell className="whitespace-nowrap">가입일</TableHeadCell>
              <TableHeadCell className="w-px whitespace-nowrap">역할 변경</TableHeadCell>
              <TableHeadCell className="w-px whitespace-nowrap">탈퇴 처리</TableHeadCell>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((user) => (
              <tr key={user.id} className="hover:bg-muted/30 transition-colors">
                <TableDataCell className="font-medium whitespace-nowrap">{user.nickname ?? '-'}</TableDataCell>
                <TableDataCell className="whitespace-nowrap">
                  <div className="flex items-center gap-3">
                    <Badge tone={USER_STATUS_TONE[user.status]}>{labelOf('userStatuses', user.status)}</Badge>
                    {user.status === 'PENDING' && <ApproveRejectButtons userId={user.id} nickname={userLabel(user.nickname, user.id)} />}
                  </div>
                </TableDataCell>
                <TableDataCell className="whitespace-nowrap">
                  <Badge tone={user.role === 'ADMIN' ? 'admin' : 'neutral'}>{labelOf('userRoles', user.role)}</Badge>
                </TableDataCell>
                <TableDataCell className="text-muted-foreground whitespace-nowrap">
                  {fmtDate(user.createdAt)}
                </TableDataCell>
                <TableDataCell className="whitespace-nowrap">
                  <ChangeRoleButton
                    userId={user.id}
                    nickname={userLabel(user.nickname, user.id)}
                    currentRole={user.role}
                    disabledReason={roleChangeBlockedReason(user, currentUserId)}
                  />
                </TableDataCell>
                <TableDataCell className="whitespace-nowrap">
                  <WithdrawUserButton
                    userId={user.id}
                    nickname={userLabel(user.nickname, user.id)}
                    isSelf={currentUserId === user.id}
                  />
                </TableDataCell>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />
    </div>
  )
}
