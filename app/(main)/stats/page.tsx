import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { StatsOverview } from '@screens/stats/stats-overview/StatsOverview'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

export const metadata: Metadata = {
  title: '성과',
}

export default async function StatsPage() {
  const token = await getAuthToken()

  const queryClient = createQueryClient()
  if (token) {
    const serverApi = createServerApi(token)
    await Promise.all([
      queryClient
        .prefetchQuery(serverApi.queryOptions('get', '/api/stats/summary', { params: { query: { currency: 'USD' } } }))
        .catch(() => undefined),
      queryClient
        .prefetchQuery(serverApi.queryOptions('get', '/api/stats/equity-curve', { params: { query: { range: 'LAST_3_MONTHS', currency: 'USD' } } }))
        .catch(() => undefined),
    ])
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StatsOverview />
    </HydrationBoundary>
  )
}
