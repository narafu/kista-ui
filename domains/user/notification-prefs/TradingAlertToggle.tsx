'use client'

import { useUpdateNotificationPrefMutation } from '@domains/user/hooks/useUpdateNotificationPrefMutation'
import { $api } from '@shared/api/client'
import type { NotificationChannel } from '@domains/user/model/types'
import { Switch } from '@/components/ui/switch'

interface Props {
  type: string
  label: string
  channel: NotificationChannel
}

export function TradingAlertToggle({ type, label, channel }: Props) {
  const { data: user } = $api.useQuery('get', '/api/auth/me')
  const enabled = user?.notificationPrefs?.[type] ?? true
  const mutation = useUpdateNotificationPrefMutation()
  // 알림 수단이 꺼져 있으면 잠근다 — 이유는 알림 수단 카드 아래(NotificationSettings)에 한 번만 보인다
  const isChannelOff = channel === 'NONE'

  function handleToggle(next: boolean) {
    mutation.mutate({ params: { path: { type } }, body: { enabled: next } })
  }

  return (
    <Switch
      checked={enabled && !isChannelOff}
      onCheckedChange={handleToggle}
      disabled={mutation.isPending || isChannelOff}
      aria-label={label}
    />
  )
}
