import { useState } from 'react'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'

interface Props {
  // 성공 토스트는 이 mutation의 hook에 둔다 — 해제에 성공하면 조회가 먼저 갱신돼 이 버튼이 사라지고, 사라진 컴포넌트의 mutate 콜백은 불리지 않는다
  mutation: ConfirmMutation<Record<string, never>>
  /** 해제하면 무엇을 받지 못하는지 */
  description: string
  size?: 'sm' | 'form'
  className?: string
}

export function DisconnectTelegramDialog({ mutation, description, size = 'sm', className }: Props) {
  const [open, setOpen] = useState(false)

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
      description={description}
      mutation={mutation}
      variables={{}}
      confirmLabel="연결 해제"
      pendingLabel="해제 중…"
    />
  )
}
