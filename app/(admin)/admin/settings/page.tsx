import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { requireAdminToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { AdminNotificationSettings } from '@domains/admin/notification/AdminNotificationSettings'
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
  const token = await requireAdminToken()
  const queryClient = createQueryClient()
  const serverApi = createServerApi(token)
  await Promise.all([
    queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/admin/settings')),
    queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/admin/notification-settings')),
    // 첫 조회가 진행 중일 때 알림 수단을 바꾸면 옛 응답이 남는다 — 푸시 기기 판단(pushEnabled)에 쓰는 내 정보도 미리 받는다
    queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/auth/me')),
  ])

  return (
    <div>
      <PageHeader title="운영 설정" description="신규 가입·계좌·전략 생성 정책" className="mb-6" />
      <HydrationBoundary state={dehydrate(queryClient)}>
        <AdminSettingsForm />
        <AdminNotificationSettings />
      </HydrationBoundary>

      <div className="mt-10 mb-6">
        <SectionTitle>가계부 공통 카테고리</SectionTitle>
        <p className="mt-1 text-sm text-muted-foreground">모든 그룹에 공통으로 노출되는 카테고리를 관리합니다.</p>
      </div>
      <SystemCategoryManager />
    </div>
  )
}
