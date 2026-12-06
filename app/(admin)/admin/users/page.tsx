import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { parseUserStatus } from '@domains/user/model/status'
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
  searchParams: Promise<{ range?: string; from?: string; to?: string; status?: string }>
}) {
  const { range: rawRange, from, to, status } = await searchParams
  const range = parseRangePreset(rawRange, 'all')
  const queryParams = { ...resolveRange(range, from, to), status: parseUserStatus(status) }
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  const serverApi = token ? createServerApi(token) : null
  const me = serverApi ? await queryClient.fetchQuery(serverApi.queryOptions('get', '/api/auth/me')).catch(() => null) : null
  if (serverApi) await queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/admin/dashboard/stats')).catch(() => null)

  return (
    <div className="reveal-stagger">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminUsersContent currentUserId={me?.id ?? null} range={range} from={from} to={to} queryParams={queryParams} />
      </HydrationBoundary>
    </div>
  )
}
