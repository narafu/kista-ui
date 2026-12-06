'use client'

import { $api } from '@shared/api/client'
import type { AdminUsersQueryParams } from '@domains/admin/model/types'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { UrlRangeFilterBar } from '@domains/meta/ui/UrlRangeFilterBar'
import { AdminUserStatusFilter } from './AdminUserStatusFilter'
import { AdminUsersTable } from './AdminUsersTable'

interface Props {
  currentUserId: string | null
  range: Parameters<typeof UrlRangeFilterBar>[0]['current']
  from?: string
  to?: string
  queryParams: AdminUsersQueryParams
}

export function AdminUsersContent({ currentUserId, range, from, to, queryParams }: Props) {
  const { data: stats } = $api.useQuery('get', '/api/admin/dashboard/stats')
  // 기간·상태 필터가 걸리면 stats 총계와 맞지 않아 건수를 생략한다
  const total = range === 'all' && !queryParams.status ? stats?.totalUsers : undefined

  return (
    <>
      {/* 조회 전·실패 시 "전체 0명"으로 보이지 않도록 건수는 데이터가 있을 때만 표시 */}
      <PageHeader title="사용자 목록" description={total != null ? `전체 ${total}명` : undefined} />
      <AdminUsersTable
        currentUserId={currentUserId}
        queryParams={queryParams}
        filterBar={
          <div className="flex flex-wrap items-center gap-2">
            <AdminUserStatusFilter current={queryParams.status} />
            <UrlRangeFilterBar current={range} from={from} to={to} />
          </div>
        }
      />
    </>
  )
}
