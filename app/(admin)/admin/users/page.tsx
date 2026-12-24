import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { requireAdminToken } from '@shared/lib/auth/token'
import { tokenUserId } from '@shared/lib/auth/jwt'
import { createServerApi } from '@shared/api/client'
import { AdminUsersContent } from '@screens/admin-users/admin-user-list/AdminUsersContent'
import { parseRangePreset, resolveRange } from '@shared/lib/date-range'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

export const metadata: Metadata = {
  title: '사용자 목록',
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>
}) {
  const { range: rawRange, from, to } = await searchParams
  const range = parseRangePreset(rawRange, 'all')
  const token = await requireAdminToken()
  const queryClient = createQueryClient()
  await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/admin/dashboard/stats'))

  return (
    <div className="reveal-stagger">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminUsersContent currentUserId={tokenUserId(token)} range={range} from={from} to={to} rangeParams={resolveRange(range, from, to)} />
      </HydrationBoundary>
    </div>
  )
}
