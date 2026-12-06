import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { AdminSettingsForm } from '@domains/admin/settings/ui/AdminSettingsForm'
import { SystemCategoryManager } from '@domains/finance/manage-categories/SystemCategoryManager'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { SectionTitle } from '@shared/ui/SectionTitle'

export const metadata: Metadata = {
  title: '운영 설정',
}

export default async function AdminSettingsPage() {
  const token = await getAuthToken()
  if (!token) redirect('/login')
  const queryClient = createQueryClient()
  await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/admin/settings'))

  return (
    <div>
      <PageHeader title="운영 설정" description="신규 가입·계좌·전략 생성 정책" className="mb-6" />
      <HydrationBoundary state={dehydrate(queryClient)}><AdminSettingsForm /></HydrationBoundary>

      <div className="mt-10 mb-6">
        <SectionTitle>가계부 공통 카테고리</SectionTitle>
        <p className="mt-1 text-sm text-muted-foreground">모든 그룹에 공통으로 노출되는 카테고리를 관리합니다.</p>
      </div>
      <SystemCategoryManager />
    </div>
  )
}
