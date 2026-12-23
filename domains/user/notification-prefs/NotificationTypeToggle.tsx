'use client'

import { useState } from 'react'
import { useUpdateNotificationPrefMutation } from '@domains/user/hooks/useUpdateNotificationPrefMutation'
import { $api } from '@shared/api/client'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import type { NotificationChannel } from '@domains/user/model/types'
import { Switch } from '@/components/ui/switch'

interface Props {
  type: string
  label: string
  channel: NotificationChannel
  /** 주면 끌 때만 이 문구로 확인받는다. 켤 때는 묻지 않는다 */
  confirmOff?: { title: string; description: string }
}

export function NotificationTypeToggle({ type, label, channel, confirmOff }: Props) {
  const { data: user } = $api.useQuery('get', '/api/auth/me')
  const enabled = user?.notificationPrefs?.[type] ?? true
  const mutation = useUpdateNotificationPrefMutation()
  const [confirming, setConfirming] = useState(false)
  // 알림 수단이 꺼져 있으면 잠근다 — 이유는 알림 수단 카드 아래(NotificationSettings)에 한 번만 보인다
  const isChannelOff = channel === 'NONE'

  function handleToggle(next: boolean) {
    if (!next && confirmOff) {
      setConfirming(true)
      return
    }
    mutation.mutate({ params: { path: { type } }, body: { enabled: next } })
  }

  return (
    <>
      <Switch checked={enabled && !isChannelOff} onCheckedChange={handleToggle} disabled={mutation.isPending || isChannelOff} aria-label={label} />
      {confirmOff && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={confirmOff.title}
          description={confirmOff.description}
          mutation={mutation}
          variables={{ params: { path: { type } }, body: { enabled: false } }}
          confirmLabel="끄기"
          pendingLabel="끄는 중…"
        />
      )}
    </>
  )
}
