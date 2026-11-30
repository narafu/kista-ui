'use client'

import { $api } from '@shared/api/client'
import { PageHeader } from '@widgets/page-header'
import { AdminPendingList } from './AdminPendingList'

export function AdminPendingPageContent() {
  const { data: stats } = $api.useQuery('get', '/api/admin/dashboard/stats')
  const pending = stats?.pendingCount ?? 0

  return (
    <>
      <PageHeader
        eyebrow="개요"
        eyebrowHref="/admin"
        title="승인 대기"
        description={pending > 0 ? `${pending}명이 승인을 기다리고 있습니다.` : '가입 신청을 검토하고 승인하거나 거절합니다.'}
      />
      <AdminPendingList />
    </>
  )
}
