import { ApiError } from '@shared/api/errors'
import { api } from '@shared/api/client'
import { logout, refreshSession, SESSION_EXPIRED } from '@shared/lib/auth/browserSession'

// 재신청하면 api가 상태를 바꾸고 옛 AT(status=REJECTED)를 거절한다. proxy는 AT 클레임으로 화면을 가르므로
// 대기 화면으로 가기 전에 AT를 갱신한다 — 안 하면 옛 클레임 때문에 /rejected로 되돌아간다
export async function reapply(): Promise<void> {
  await api.POST('/api/auth/approval-requests')
  const refreshed = await refreshSession()
  if (refreshed === 'rejected') return logout(SESSION_EXPIRED)
  // 재신청은 됐지만 새 AT를 못 받았다 — 호출부가 실패로 알리고(버튼 복구) 이동하지 않는다
  if (refreshed === 'unavailable') throw new ApiError(503, null)
}
