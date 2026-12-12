'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { $api } from '@shared/api/client'
import { landingPath } from '@shared/lib/auth/session'

// 승인 대기·반려 화면 — 화면이 보일 때(포커스마다, staleTime 0)와 30초마다 /me를 조회해 상태가 바뀌면 이동한다. 조회 실패는 표시하지 않는다(다음 조회가 이어 간다).
// ponytail: 서버 page의 getMe와 /me를 한 번 더 부른다 — 대기 화면은 드물게 열려 hydration을 붙이지 않았다
// 반려 화면은 클라이언트 조회가 이것뿐이다 — 관리자 승인으로 옛 AT가 거절(TOKEN_STALE_ROLE)되면 갱신 뒤 다시 불러 proxy가 새 클레임으로 보낸다
export function PendingStatusWatcher({ here = '/pending' }: { here?: '/pending' | '/rejected' }) {
  const router = useRouter()
  const { data } = $api.useQuery('get', '/api/auth/me', undefined, { staleTime: 0, refetchInterval: 30_000, refetchOnWindowFocus: true })
  const status = data?.status

  useEffect(() => {
    if (!status) return
    const path = landingPath({ status }, here)
    if (path) router.replace(path)
  }, [status, router, here])

  return null
}
