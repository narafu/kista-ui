'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { NotificationChannel } from '@domains/user/model/types'
import { TelegramConnectForm } from './TelegramConnectForm'
import { TelegramDisconnectButton } from './TelegramDisconnectButton'
import { useTelegramConnectForm } from './useTelegramConnectForm'

interface Props {
  hasTelegram: boolean
  currentChannel: NotificationChannel
}

export function PendingTelegramConnect({ hasTelegram, currentChannel }: Props) {
  const [showForm, setShowForm] = useState(false)
  const form = useTelegramConnectForm(currentChannel, () => setShowForm(false))

  if (hasTelegram) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-status-ok font-medium">✓ 텔레그램 봇이 연결되었습니다</p>
        <TelegramDisconnectButton size="form" className="w-full" />
      </div>
    )
  }

  if (showForm) {
    return <TelegramConnectForm form={form} onCancel={() => { setShowForm(false); form.reset() }} />
  }

  return (
    <div className="flex flex-col gap-3">
      <Button variant="outline" size="form" className="w-full" onClick={() => setShowForm(true)}>
        텔레그램 봇 연결하기
      </Button>
      <p className="text-sm text-muted-foreground">
        텔레그램 봇을 연결하면 승인 결과를 알림으로 받을 수 있습니다.
      </p>
    </div>
  )
}
