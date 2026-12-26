import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { DisconnectTelegramDialog } from './DisconnectTelegramDialog'

interface Props {
  size?: 'sm' | 'form'
  className?: string
}

/** 개인 텔레그램 봇 해제 */
export function TelegramDisconnectButton(props: Props) {
  const mutation = $api.useMutation('delete', '/api/settings/telegram', {
    meta: { invalidates: ['/api/auth/me'] },
    onSuccess: () => { toast.success('텔레그램 연결을 해제했습니다') },
  })
  return <DisconnectTelegramDialog mutation={mutation} description="해제하면 텔레그램으로 매매 체결·시스템 알림을 받을 수 없습니다." {...props} />
}
