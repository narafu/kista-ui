'use client'

import { useEffect } from 'react'
import { ensurePushRegistered } from '../api'
import type { NotificationChannel } from '@shared/lib/api-schema'

interface Props {
  notificationChannel: NotificationChannel
}

// 푸시 알림 채널 사용자: 이미 허용된 기기에서만 FCM 토큰을 자동 등록한다.
// 미결정(default) 기기는 설정 화면의 채널 변경(사용자 제스처)에서 권한을 요청한다 — 진입 즉시 권한 팝업 금지.
export function FcmAutoRegister({ notificationChannel }: Props) {
  useEffect(() => {
    if (notificationChannel !== 'FCM' && notificationChannel !== 'ALL') return

    ensurePushRegistered({ prompt: false }).catch(() => {})
  }, [notificationChannel])

  return null
}
