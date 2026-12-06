'use client'

import { $api } from '@shared/api/client'
import { FcmAutoRegister } from '@domains/user/fcm/providers/FcmAutoRegister'
import { FcmForegroundListener } from '@domains/user/fcm/providers/FcmForegroundListener'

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
