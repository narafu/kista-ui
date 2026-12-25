'use client'

import dynamic from 'next/dynamic'
import { $api } from '@shared/api/client'

// Firebase 코드는 푸시 채널 사용자만, 화면이 뜬 뒤에 받는다 — 레이아웃에서 정적으로 가져오면 모든 화면의 첫 코드에 실린다.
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

// notificationChannel을 레이아웃 SSR getMe 대신 canonical me query에서 소비한다.
export function FcmBridge() {
  const { data: me } = $api.useQuery('get', '/api/auth/me')
  const channel = me?.notificationChannel
  if (channel !== 'FCM' && channel !== 'ALL') return null
  return (
    <>
      <FcmAutoRegister notificationChannel={channel} />
      <FcmForegroundListener />
    </>
  )
}
