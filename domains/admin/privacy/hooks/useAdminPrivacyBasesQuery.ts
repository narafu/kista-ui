'use client'

import { api } from '@shared/api/client'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { AdminPrivacyBasesQueryParams } from '../model/types'

// 관리자 — PRIVACY P 매매표 목록(커서 페이지형, release_date DESC). 기간은 range·from/to·sinceYearlyReset 중 하나만(둘 이상이면 400).
// 키는 $api 경로 키 모양이라 등록·수정 뒤 전역 무효화(/api/admin/privacy-trade-bases)가 목록·시계열 둘 다 닿는다
export function useAdminPrivacyBasesQuery(params: AdminPrivacyBasesQueryParams = {}) {
  const { sinceYearlyReset, ...rest } = params
  const query = { ...rest, sinceYearlyReset: sinceYearlyReset || undefined }
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/admin/privacy-trade-bases', { params: { query } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/admin/privacy-trade-bases', { params: { query: { ...query, cursor } } })).data!,
  })
}
