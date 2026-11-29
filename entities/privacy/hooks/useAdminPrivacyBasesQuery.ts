'use client'

import { useQuery } from '@tanstack/react-query'

import { useCursorInfiniteQuery } from '@shared/lib/query'
import { listAdminPrivacyBases, listAdminPrivacySeries } from '../api'
import { privacyKeys, type AdminPrivacyBasesQueryParams } from '../model/queryKeys'

export function useAdminPrivacyBasesQuery(params: AdminPrivacyBasesQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: privacyKeys.list(params),
    fetchPage: (cursor) => listAdminPrivacyBases({ ...params, cursor }),
  })
}

export function useAdminPrivacySeriesQuery() {
  return useQuery({
    queryKey: privacyKeys.series(),
    queryFn: listAdminPrivacySeries,
  })
}
