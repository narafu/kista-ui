import { ApiError } from '@shared/api/errors'
import { getApiBaseUrl } from '@shared/lib/env'
import type { MetaBundle } from '../model/types'
import { fallbackMeta, rememberMeta } from './metaFallback'

// /api/meta는 permitAll + 사용자 무관 메타. 관리자 운영 설정(전략·증권사 enabled, 필드 정책, approvalRequired, benchmarkEtf)이 실려
// 저장 즉시 반영되도록 Data Cache에 담지 않는다 — Next Data Cache는 응답 Cache-Control이 아니라 fetch 옵션(revalidate)만 보고 저장한다.
// 조회가 실패하면 10분 안에 받은 값으로 버틴다(metaFallback.ts)
export async function getMetaBundle(): Promise<MetaBundle> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/meta`, { cache: 'no-store' })
    if (!res.ok) throw new ApiError(res.status, null)
    const meta = (await res.json()) as MetaBundle
    rememberMeta(meta)
    return meta
  } catch (err) {
    const fallback = fallbackMeta()
    if (!fallback) throw err
    console.warn(`[meta] 조회 실패로 ${fallback.ageSeconds}초 전 값을 쓴다: ${err instanceof ApiError ? err.status : 'network'}`)
    return fallback.meta
  }
}
