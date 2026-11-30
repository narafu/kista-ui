import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { AdminPendingPageContent } from '@widgets/admin-user-list'
import { HydrationBoundary, createQueryClient } from '@shared/lib/query'

export const metadata: Metadata = {
  title: '가입 승인 대기',
}

export default async function AdminPendingPage() {
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/admin/dashboard/stats')).catch(() => null)

  return (
    <div className="reveal-stagger">
      <HydrationBoundary state={dehydrate(queryClient)}><AdminPendingPageContent /></HydrationBoundary>
    </div>
  )
}
