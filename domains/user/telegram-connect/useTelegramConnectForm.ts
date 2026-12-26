'use client'

import { $api } from '@shared/api/client'
import type { NotificationChannel } from '@domains/user/model/types'
import { useTelegramForm } from './useTelegramForm'

/** 개인 텔레그램 봇 연결 — 연결 성공 시 알림 수단에 텔레그램을 자동 추가한다. */
export function useTelegramConnectForm(currentChannel: NotificationChannel, onConnected?: () => void) {
  const updateMutation = $api.useMutation('put', '/api/settings/telegram', { meta: { invalidates: ['/api/auth/me'] } })
  const updateChannelMutation = $api.useMutation('patch', '/api/settings/notification-channel', { meta: { invalidates: ['/api/auth/me'] } })

  return useTelegramForm({
    mutation: updateMutation,
    onDone: () => {
      onConnected?.()
      const nextChannel: NotificationChannel | null =
        currentChannel === 'NONE' ? 'TELEGRAM'
        : currentChannel === 'FCM' ? 'ALL'
        : null
      if (nextChannel) updateChannelMutation.mutate({ body: { channel: nextChannel } })
    },
  })
}
