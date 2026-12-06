import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { SettingsPageContent } from '@screens/settings/SettingsPageContent'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

export const metadata: Metadata = {
  title: '계정 설정',
}

export default async function SettingsPage() {
  const token = await getAuthToken()
  const queryClient = createQueryClient()
  if (token) await queryClient.prefetchQuery(createServerApi(token).queryOptions('get', '/api/auth/me'))

  return (
    <div className="max-w-[880px]">
      <PageHeader eyebrow="설정" title="계정 설정" />

      <HydrationBoundary state={dehydrate(queryClient)}><SettingsPageContent /></HydrationBoundary>
    </div>
  )
}
