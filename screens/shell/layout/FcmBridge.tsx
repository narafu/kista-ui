'use client'

import dynamic from 'next/dynamic'
import { useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'

// Firebase 코드는 푸시를 쓰는 사용자만, 화면이 뜬 뒤에 받는다 — 레이아웃에서 정적으로 가져오면 모든 화면의 첫 코드에 실린다.
// 그리는 것이 없는 기능이라 받기에 실패해도 화면을 오류로 바꾸지 않는다(다음 진입에서 다시 받는다)
const Nothing = () => null
const FcmAutoRegister = dynamic(
  () => import('@domains/user/fcm/providers/FcmAutoRegister').then((m) => m.FcmAutoRegister, () => Nothing),
  { ssr: false },
)
const FcmForegroundListener = dynamic(
  () => import('@domains/user/fcm/providers/FcmForegroundListener').then((m) => m.FcmForegroundListener, () => Nothing),
  { ssr: false },
)

// 기기 등록 하나를 개인 알림과 관리자 알림이 함께 쓴다 — 개인 수단이 아니라 둘을 합친 pushEnabled로 판단한다.
// 레이아웃 SSR getMe 대신 canonical me query에서 소비한다.
export function FcmBridge() {
  const { data: me } = $api.useQuery('get', '/api/auth/me')
  const queryClient = useQueryClient()
  // 서버는 me를 모른 채 비워 그린다. 화면(설정)이 me를 미리 받아 두면 hydrate 때 이미 값을 알아, 바로 그리면 서버 HTML과 어긋난다
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false)
  if (!mounted || !me?.pushEnabled) return null
  return (
    <>
      {/* 받을 수 있는 관리자가 있는지(noReachableAdmin)는 등록 기기 수에 달렸다. 관리자 설정을 열지 않았으면 아무 일도 없다 */}
      <FcmAutoRegister onRegistered={() => void invalidateApiPaths(queryClient, ['/api/admin/notification-settings'])} />
      <FcmForegroundListener />
    </>
  )
}
