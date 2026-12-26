import { toast } from 'sonner'
import { DisconnectTelegramDialog } from '@domains/user/telegram-connect/DisconnectTelegramDialog'
import { TelegramPanel } from '@domains/user/telegram-connect/TelegramPanel'
import { useTelegramForm } from '@domains/user/telegram-connect/useTelegramForm'
import { $api } from '@shared/api/client'

interface Props {
  hasTelegram: boolean
  botUsername?: string | null
}

/** 관리자 알림 전용 봇. 연결·해제하면 서버가 알림 수단까지 함께 바꾼다 */
export function AdminTelegramPanel({ hasTelegram, botUsername }: Props) {
  const connect = $api.useMutation('put', '/api/admin/notification-settings/telegram')
  const form = useTelegramForm({ mutation: connect })
  const disconnect = $api.useMutation('delete', '/api/admin/notification-settings/telegram', {
    onSuccess: () => { toast.success('텔레그램 연결을 해제했습니다') },
  })
  return (
    <TelegramPanel
      description="관리자 알림 전용 봇"
      hasTelegram={hasTelegram}
      botUsername={botUsername}
      form={form}
      disconnect={<DisconnectTelegramDialog mutation={disconnect} description="해제하면 텔레그램으로 관리자 알림을 받을 수 없습니다." className="shrink-0" />}
    />
  )
}
