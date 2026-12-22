import { useState } from 'react'
import { toast } from 'sonner'
import { buttonVariants } from '@/components/ui/button-variants'
import { $api } from '@shared/api/client'
import { cn } from '@shared/lib/utils'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'

interface Props {
  size?: 'sm' | 'form'
  className?: string
}

export function TelegramDisconnectButton({ size = 'sm', className }: Props) {
  const [open, setOpen] = useState(false)
  // 토스트를 mutate 콜백이 아니라 hook에 둔다 — 해제에 성공하면 me가 먼저 갱신돼 이 버튼이 사라지고, 사라진 컴포넌트의 mutate 콜백은 불리지 않는다
  const mutation = $api.useMutation('delete', '/api/settings/telegram', {
    meta: { invalidates: ['/api/auth/me'] },
    onSuccess: () => { toast.success('텔레그램 연결을 해제했습니다') },
  })

  return (
    <ConfirmDialog
      trigger={
        <button type="button" aria-disabled={mutation.isPending} onClick={blockTriggerWhile(mutation.isPending)} className={cn(buttonVariants({ variant: 'destructive', size }), className)}>
          {mutation.isPending ? '해제 중…' : '연결 해제'}
        </button>
      }
      open={open}
      onOpenChange={setOpen}
      title="텔레그램 연결을 해제하시겠습니까?"
      description="해제하면 텔레그램으로 매매 체결·시스템 알림을 받을 수 없습니다."
      mutation={mutation}
      variables={{}}
      confirmLabel="연결 해제"
      pendingLabel="해제 중…"
    />
  )
}
