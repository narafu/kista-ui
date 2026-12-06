import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { HousingBenchmarkComparison } from '@screens/stats-benchmark/benchmark-comparison/HousingBenchmarkComparison'
import { getAuthToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { todayKst } from '@shared/lib/format'

export const metadata: Metadata = {
  title: '벤치마크',
}

export default async function BenchmarkPage() {
  const token = await getAuthToken()

  const queryClient = createQueryClient()
  if (token) {
    const serverApi = createServerApi(token)
    await Promise.all([
      queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/accounts')).catch(() => undefined),
      queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/trading-cycles')).catch(() => undefined),
    ])
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <HousingBenchmarkComparison enabled defaultTo={todayKst()} />
    </HydrationBoundary>
  )
}
