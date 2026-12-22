import { Input } from '@/components/ui/input'
import { FormActions } from '@shared/ui/FormActions'
import { SecretInput } from '@shared/ui/SecretInput'
import { FormField } from '@shared/ui/form/FormField'
import type { useTelegramConnectForm } from './useTelegramConnectForm'

interface Props {
  // 폼 상태는 부모가 갖는다 — 연결에 성공하면 me가 먼저 갱신돼 이 폼이 사라지므로, 여기 두면 성공 토스트와 알림 수단 변경이 불리지 않는다
  form: ReturnType<typeof useTelegramConnectForm>
  onCancel?: () => void
  /** 버튼 줄 — 카드 폭을 다 쓰지 않을 때 */
  actionsClassName?: string
}

export function TelegramConnectForm({ form, onCancel, actionsClassName }: Props) {
  return (
    <form onSubmit={form.submit} className="flex flex-col gap-3">
      <FormField control={form.control} name="botToken" id="telegram-bot-token" label="Bot Token" className="space-y-2 text-left">
        {(f) => <SecretInput {...f} secretName="Bot Token" placeholder="123456:ABC-DEF…" className="h-12" disabled={form.isPending} />}
      </FormField>
      <FormField control={form.control} name="chatId" id="telegram-chat-id" label="Chat ID" className="space-y-2 text-left">
        {(f) => <Input {...f} placeholder="-100123456789" className="h-12" disabled={form.isPending} maxLength={50} />}
      </FormField>
      <FormActions form={form} label="연결하기" pendingLabel="연결 중…" onCancel={onCancel} className={actionsClassName} />
    </form>
  )
}
