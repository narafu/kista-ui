import { cache } from 'react'
import { ApiError } from '@shared/api/errors'
import { getApiBaseUrl } from '@shared/lib/env'
import type { MetaBundle } from '../model/types'

// /api/meta는 permitAll + 사용자 무관 메타. 관리자 운영 설정(전략·증권사 enabled, 필드 정책, approvalRequired, benchmarkEtf)이 실려
// 저장 즉시 반영되도록 Data Cache에 담지 않는다 — Next Data Cache는 응답 Cache-Control이 아니라 fetch 옵션(revalidate)만 보고 저장한다.
// no-store fetch는 요청 안에서도 중복 제거되지 않아(레이아웃과 페이지가 각각 부르면 2번) React cache()로 한 요청에 한 번만 받는다
export const getMetaBundle = cache(async (): Promise<MetaBundle> => {
  const res = await fetch(`${getApiBaseUrl()}/api/meta`, { cache: 'no-store' })
  if (!res.ok) throw new ApiError(res.status, null)
  return res.json() as Promise<MetaBundle>
})
