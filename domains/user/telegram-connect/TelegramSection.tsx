'use client'

import { Send, Check } from 'lucide-react'
import { Badge } from '@shared/ui/Badge'
import type { NotificationChannel } from '@domains/user/model/types'
import { TelegramConnectForm } from './TelegramConnectForm'
import { TelegramDisconnectButton } from './TelegramDisconnectButton'
import { useTelegramConnectForm } from './useTelegramConnectForm'

interface Props {
  hasTelegram: boolean
  telegramBotUsername?: string | null
  currentChannel: NotificationChannel
}

export function TelegramSection({ hasTelegram, telegramBotUsername, currentChannel }: Props) {
  const form = useTelegramConnectForm(currentChannel)

  return (
    <div className="flex flex-col gap-4">
      {/* 헤더 행: 아이콘 + 타이틀/서브타이틀 + 연결됨 배지 */}
      <div className="flex items-center gap-3">
        <div className="size-[26px] rounded-[6px] bg-[#229ED9] grid place-items-center shrink-0">
          <Send size={14} color="white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold leading-tight">텔레그램 알림</div>
          <div className="text-sm text-muted-foreground mt-0.5">매매 체결 및 시스템 이벤트 실시간 알림</div>
        </div>
        {hasTelegram && (
          <Badge tone="ok" size="sm" className="gap-1 shrink-0">
            <Check size={10} />
            <span>연결됨</span>
          </Badge>
        )}
      </div>

      {hasTelegram ? (
        <div className="bg-muted rounded-[10px] px-3 py-3">
          <div className="text-sm text-muted-foreground mb-1">연결된 채팅</div>
          <div className="flex items-center justify-between gap-3 min-w-0">
            {/* telegramBotUsername은 nullable 컬럼이라 레거시 연결은 값이 없을 수 있다 — 로딩 상태가 아니다 */}
            <div className="text-sm font-bold font-mono truncate min-w-0">
              {telegramBotUsername ? `@${telegramBotUsername}` : '-'}
            </div>
            <TelegramDisconnectButton className="shrink-0" />
          </div>
        </div>
      ) : (
        <TelegramConnectForm form={form} actionsClassName="w-fit" />
      )}
    </div>
  )
}
