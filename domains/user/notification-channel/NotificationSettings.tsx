'use client'

import { $api } from '@shared/api/client'
import type { NotificationChannel } from '@domains/user/model/types'
import { ChannelPicker } from './ChannelPicker'

interface Props {
  currentChannel: NotificationChannel
  hasTelegram: boolean
}

/** 개인 알림 수단 */
export function NotificationSettings({ currentChannel, hasTelegram }: Props) {
  const mutation = $api.useMutation('patch', '/api/settings/notification-channel', { meta: { invalidates: ['/api/auth/me'] } })
  return (
    <ChannelPicker
      currentChannel={currentChannel}
      hasTelegram={hasTelegram}
      onChange={(channel) => mutation.mutateAsync({ body: { channel } })}
    />
  )
}
