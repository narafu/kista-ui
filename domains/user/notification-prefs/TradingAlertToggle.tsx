'use client'

import { toast } from 'sonner'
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
  const isChannelOff = channel === 'NONE'

  function handleToggle(next: boolean) {
    if (isChannelOff) {
      toast.info('알림 수단을 먼저 선택하세요')
      return
    }
    mutation.mutate({ params: { path: { type } }, body: { enabled: next } })
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Switch
        checked={enabled && !isChannelOff}
        onCheckedChange={handleToggle}
        disabled={mutation.isPending}
        aria-label={label}
        className={isChannelOff ? 'opacity-50' : ''}
      />
      {isChannelOff && (
        <span className="text-sm text-muted-foreground">알림 수단을 먼저 선택하세요</span>
      )}
    </div>
  )
}
