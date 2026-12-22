import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { requireAdminToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { AdminOverviewContent } from '@screens/admin-users/admin-user-list/AdminOverviewContent'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

export const metadata: Metadata = {
  title: '관리자',
}

export default async function AdminOverviewPage() {
  const token = await requireAdminToken()
  const queryClient = createQueryClient()
  // prefetchQuery는 실패해도 던지지 않는다 — 실패하면 클라이언트가 다시 받는다
  await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/admin/dashboard/stats'))

  return (
    <div className="reveal-stagger">
      <PageHeader title="개요" description="사용자 현황 및 최근 대기 목록" />

      <HydrationBoundary state={dehydrate(queryClient)}><AdminOverviewContent /></HydrationBoundary>
    </div>
  )
}
