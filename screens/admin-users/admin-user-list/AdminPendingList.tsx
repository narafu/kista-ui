'use client'

import { Clock } from 'lucide-react'
import { useAdminUsersQuery } from '@domains/admin/hooks/useAdminQueries'
import { userLabel } from '@domains/admin/model/userLabel'
import { ApproveRejectButtons } from '@domains/admin/approve-reject/ApproveRejectButtons'
import { fmtDate } from '@shared/lib/format/date'
import { EmptyState } from '@shared/ui/EmptyState'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { LoadMoreButton } from '@shared/ui/data-list/LoadMoreButton'
import { SectionError } from '@shared/ui/SectionError'

interface Props {
  max?: number
}

export function AdminPendingList({ max }: Props) {
  const { items: users, isLoading, isError, error, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } =
    useAdminUsersQuery({ status: 'PENDING', size: max })

  if (isError) return <SectionError message="가입 신청 목록을 불러오지 못했습니다." error={error} />
  if (isLoading) return <LoadingRow />

  if (users.length === 0) {
    return (
      <EmptyState message="새로운 가입 신청이 없습니다.">
        <Clock className="size-10 text-muted-foreground mx-auto mb-4" />
      </EmptyState>
    )
  }

  return (
    <div>
      <div className="grid grid-cols-1 gap-3">
        {users.map((user) => (
          <div
            key={user.id}
            className="rounded-xl border border-border bg-background px-5 py-4 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <p className="font-semibold truncate">{user.nickname ?? '-'}</p>
              <p className="text-sm text-muted-foreground mt-0.5">
                가입일 {fmtDate(user.createdAt)}
              </p>
            </div>
            <ApproveRejectButtons userId={user.id} nickname={userLabel(user.nickname, user.id)} />
          </div>
        ))}
      </div>

      {!max && <LoadMoreButton hasMore={hasNextPage} isFetching={isFetchingNextPage} isError={isFetchNextPageError} onLoadMore={fetchNextPage} />}
    </div>
  )
}
