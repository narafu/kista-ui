'use client'

import type { NotificationChannel } from '@domains/user/model/types'
import { TelegramDisconnectButton } from './TelegramDisconnectButton'
import { TelegramPanel } from './TelegramPanel'
import { useTelegramConnectForm } from './useTelegramConnectForm'

interface Props {
  hasTelegram: boolean
  telegramBotUsername?: string | null
  currentChannel: NotificationChannel
}

/** 개인 텔레그램 봇 */
export function TelegramSection({ hasTelegram, telegramBotUsername, currentChannel }: Props) {
  const form = useTelegramConnectForm(currentChannel)
  return (
    <TelegramPanel
      description="매매 체결 및 시스템 이벤트 실시간 알림"
      hasTelegram={hasTelegram}
      botUsername={telegramBotUsername}
      form={form}
      disconnect={<TelegramDisconnectButton className="shrink-0" />}
    />
  )
}
