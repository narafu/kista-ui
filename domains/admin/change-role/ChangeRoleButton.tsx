'use client'

import { useId, useState } from 'react'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { UserRole } from '@domains/user/model/types'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import { Spinner } from '@shared/ui/Spinner'
import { cn } from '@shared/lib/utils'

interface Props {
  userId: string
  nickname: string
  currentRole: UserRole
  // 값이 있으면 버튼을 끄고 이 이유를 스크린리더에 알린다(본인, 승인되지 않은 사용자)
  disabledReason?: string
}

const TRIGGER_CLASS = cn(buttonVariants({ variant: 'outline', size: 'xs' }))

export function ChangeRoleButton({ userId, nickname, currentRole, disabledReason }: Props) {
  const [open, setOpen] = useState(false)
  // PC 표와 모바일 카드가 함께 그려져 사용자 id로는 겹친다
  const reasonId = useId()
  const mutation = $api.useMutation('patch', '/api/admin/users/{userId}/role', { meta: { invalidates: ['/api/admin/dashboard/stats'] } })
  const newRole: UserRole = currentRole === 'ADMIN' ? 'USER' : 'ADMIN'
  const { labelOf } = useMeta()
  const newRoleLabel = labelOf('userRoles', newRole)

  if (disabledReason) {
    return (
      <>
        <Button variant="outline" size="xs" disabled aria-describedby={reasonId}>
          {newRoleLabel}로 변경
        </Button>
        <span id={reasonId} className="sr-only">{disabledReason}</span>
      </>
    )
  }

  return (
    <>
      <ConfirmDialog
        // disabled로 바꾸면 확인 후 포커스가 body로 빠져 트리거로 복귀하지 못한다
        trigger={
          <button type="button" aria-disabled={mutation.isPending} onClick={blockTriggerWhile(mutation.isPending)} className={TRIGGER_CLASS}>
            {mutation.isPending ? (
              <><Spinner size={11} />변경 중…</>
            ) : `${newRoleLabel}로 변경`}
          </button>
        }
        open={open}
        onOpenChange={setOpen}
        size="default"
        destructive={false}
        title="역할을 변경하시겠습니까?"
        description={
          <>
            {`${nickname} 님의 역할을 ${labelOf('userRoles', currentRole)}에서 ${newRoleLabel}로 변경합니다.`}
            {newRole === 'ADMIN' && ' 관리자는 모든 관리자 기능에 접근할 수 있습니다.'}
          </>
        }
        confirmLabel="변경"
        mutation={mutation}
        variables={{ params: { path: { userId } }, body: { role: newRole } }}
        onSuccess={() => toast.success(`${nickname} 님의 역할을 ${newRoleLabel}로 변경했습니다`)}
      />
    </>
  )
}
