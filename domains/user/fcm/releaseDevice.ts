import type { QueryClient } from '@tanstack/react-query'
import { $api } from '@shared/api/client'
import { unregisterPush } from './api'

/**
 * 알림 수단에서 푸시를 뺀 뒤 부른다. 기기 등록 하나를 개인 알림과 관리자 알림이 함께 써서, 둘 다 푸시를 쓰지 않을 때만 해지한다.
 * 내 정보를 확인하지 못하면 등록을 둔다 — 남은 등록으로는 알림이 가지 않지만, 잘못 해지하면 다른 쪽 알림이 끊긴다
 */
export async function releaseDeviceIfUnused(queryClient: QueryClient): Promise<void> {
  try {
    // 수단을 바꾼 mutation이 me를 이미 다시 받았으면 캐시를 쓰고, 그 재조회가 실패했으면(무효인 채) 한 번 더 받는다
    const me = await queryClient.fetchQuery($api.queryOptions('get', '/api/auth/me'))
    if (!me.pushEnabled) await unregisterPush()
  } catch {}
}
