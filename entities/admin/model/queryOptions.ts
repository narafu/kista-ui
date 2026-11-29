import { queryOptions } from '@tanstack/react-query'

import { getAdminStats } from '../api'
import { adminKeys } from './queryKeys'
import type { AdminStats } from './types'

export function adminStatsQueryOptions(token?: string) {
  return queryOptions<AdminStats>({
    queryKey: adminKeys.stats(),
    queryFn: () => getAdminStats(token),
  })
}
