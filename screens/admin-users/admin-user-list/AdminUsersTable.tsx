'use client'

import { useAdminUsersQuery } from '@domains/admin/hooks/useAdminQueries'
import { userLabel } from '@domains/admin/model/userLabel'
import type { AdminUser, AdminUsersQueryParams } from '@domains/admin/model/types'
import { ApproveRejectButtons } from '@domains/admin/approve-reject/ApproveRejectButtons'
import { ChangeRoleButton } from '@domains/admin/change-role/ChangeRoleButton'
import { WithdrawUserButton } from '@domains/admin/withdraw-user/WithdrawUserButton'
import { fmtDate, fmtDateTime } from '@shared/lib/format'
import { PAGE_SIZE } from '@shared/lib/date-range'
import { DataList, type DataListColumn } from '@shared/ui/data-list/DataList'
import { Surface } from '@shared/ui/Surface'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { Badge } from '@shared/ui/Badge'
import { USER_STATUS_TONE } from '@domains/user/model/status'
import { useMeta } from '@domains/meta/providers/MetaProvider'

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
  const { items: users, isLoading, isError, error, isPlaceholderData, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminUsersQuery({ range: queryParams?.range, from: queryParams?.from, to: queryParams?.to, status: queryParams?.status, size: PAGE_SIZE })
  const { labelOf } = useMeta()

  const filtered = (!!queryParams?.range && queryParams.range !== 'ALL') || !!queryParams?.from || !!queryParams?.to || !!queryParams?.status
  const columns: DataListColumn<AdminUser>[] = [
    { key: 'nickname', header: '닉네임', mobile: 'title', className: 'font-medium [overflow-wrap:anywhere]', cell: (user) => user.nickname ?? '-' },
    {
      key: 'status',
      header: '상태',
      mobile: 'badge',
      className: 'whitespace-nowrap',
      cell: (user) => (
        <div className="flex items-center justify-center gap-3">
          <Badge tone={USER_STATUS_TONE[user.status]}>{labelOf('userStatuses', user.status)}</Badge>
          {(user.status === 'PENDING' || user.status === 'REJECTED') && (
            <ApproveRejectButtons userId={user.id} nickname={userLabel(user.nickname, user.id)} rejected={user.status === 'REJECTED'} />
          )}
        </div>
      ),
    },
    { key: 'role', header: '역할', className: 'whitespace-nowrap', cell: (user) => <Badge tone={user.role === 'ADMIN' ? 'admin' : 'neutral'}>{labelOf('userRoles', user.role)}</Badge> },
    { key: 'createdAt', header: '가입일', className: 'whitespace-nowrap text-muted-foreground', cell: (user) => fmtDate(user.createdAt) },
    // 이 기능을 배포한 뒤의 접속부터 쌓인다 — null은 접속한 적이 없다는 뜻이 아니다
    { key: 'lastAccessedAt', header: '마지막 접속', className: 'lg:whitespace-nowrap text-muted-foreground', cell: (user) => (user.lastAccessedAt ? fmtDateTime(user.lastAccessedAt) : '기록 없음') },
    {
      key: 'changeRole',
      header: '역할 변경',
      className: 'whitespace-nowrap',
      cell: (user) => (
        <ChangeRoleButton
          userId={user.id}
          nickname={userLabel(user.nickname, user.id)}
          currentRole={user.role}
          disabledReason={roleChangeBlockedReason(user, currentUserId)}
        />
      ),
    },
    {
      key: 'withdraw',
      header: '탈퇴 처리',
      className: 'whitespace-nowrap',
      cell: (user) => <WithdrawUserButton userId={user.id} nickname={userLabel(user.nickname, user.id)} isSelf={currentUserId === user.id} />,
    },
  ]

  return (
    <div>
      {/* 0건·실패여도 필터는 남겨 조건을 바꿔 복구할 수 있게 한다 */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>{filterBar}</div>
        <RefreshingStatus active={isPlaceholderData} />
      </div>
      <Surface size="flush" className="overflow-hidden" aria-busy={isPlaceholderData}>
        <DataList
          label="사용자 목록"
          rows={users}
          columns={columns}
          rowKey={(user) => user.id}
          isLoading={isLoading}
          isError={isError}
          error={error}
          errorMessage="사용자 목록을 불러오지 못했습니다."
          empty={filtered ? '조건에 맞는 사용자가 없습니다.' : '등록된 사용자가 없습니다.'}
          loadMore={{ hasMore: hasNextPage, isFetching: isFetchingNextPage, isError: isFetchNextPageError, onLoadMore: fetchNextPage }}
        />
      </Surface>
    </div>
  )
}
