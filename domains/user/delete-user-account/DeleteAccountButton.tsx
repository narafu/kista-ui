'use client'

import { useState } from 'react'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { $api } from '@shared/api/client'

const DELETED_DATA = '모든 계좌, 전략, 거래 내역, 가계부 기록, 설정'
const CONFIRM_TEXT = '회원 탈퇴'

export function DeleteAccountButton() {
  const [open, setOpen] = useState(false)
  // 성공 뒤 이동하기 전까지 다이얼로그가 열려 있어 확인이 다시 눌리지 않게 잠근다. 실패하면 켜지지 않는다
  const [leaving, setLeaving] = useState(false)
  const mutation = $api.useMutation('delete', '/api/auth/me', { meta: { invalidate: false } })

  async function handleDelete() {
    try {
      await mutation.mutateAsync({})
      setLeaving(true)
      window.location.href = '/'
    } catch {
      // 실패 토스트는 전역 MutationCache가 띄운다
    }
  }

  const blocked = mutation.isPending || leaving

  return (
    <>
      <ConfirmDialog
        trigger={
          <button type="button" aria-disabled={blocked} onClick={blockTriggerWhile(blocked)} className={cn(buttonVariants({ variant: 'destructive' }))}>
            회원 탈퇴
          </button>
        }
        open={open}
        onOpenChange={setOpen}
        size="default"
        title={<span className="text-destructive">정말 탈퇴하시겠습니까?</span>}
        description={
          <>
            {DELETED_DATA}이 삭제되며 복구할 수 없습니다. 증권사에 접수된 미체결 주문은 취소를 시도하지만 남을 수 있으니, 탈퇴 전에 증권사 앱에서 확인하세요. 계속하려면 <strong className="text-foreground">{CONFIRM_TEXT}</strong>를 입력하세요.
          </>
        }
        typeToConfirm={CONFIRM_TEXT}
        confirmLabel="탈퇴 확인"
        pendingLabel="처리 중…"
        onConfirm={handleDelete}
        pending={blocked}
      />
      <p className="text-sm text-muted-foreground mt-2">
        탈퇴하면 {DELETED_DATA}이 삭제됩니다.
      </p>
    </>
  )
}
