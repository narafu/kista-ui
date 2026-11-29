import type { operations } from '@shared/lib/api-types'

type ListBasesQuery = NonNullable<operations['listBases']['parameters']['query']>

export interface AdminPrivacyBasesQueryParams {
  range?: ListBasesQuery['range']
  from?: string
  to?: string
  sinceYearlyReset?: boolean
  size?: number
}

export const privacyKeys = {
  // 등록·수정 뒤 목록과 차트 시계열을 함께 다시 받는다
  all: ['admin-privacy-bases'] as const,
  list: (params: AdminPrivacyBasesQueryParams = {}) => [
    ...privacyKeys.all,
    'list',
    params.range ?? '',
    params.from ?? '',
    params.to ?? '',
    params.sinceYearlyReset ? 'yearly-reset' : '',
    params.size ?? '',
  ] as const,
  series: () => [...privacyKeys.all, 'series'] as const,
}
