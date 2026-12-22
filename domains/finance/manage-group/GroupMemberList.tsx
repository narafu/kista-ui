'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { $api } from '@shared/api/client'
import { Badge } from '@shared/ui/Badge'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'
import type { FinanceGroupMember } from '@domains/finance/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'

// kista-api가 닉네임을 내려준다. 닉네임이 없는 사용자(미설정)만 userId 앞 8자로 그린다.
function memberLabel(member: FinanceGroupMember) {
  return member.nickname ?? member.userId.slice(0, 8)
}

interface Props {
  groupId: string
  members: FinanceGroupMember[]
  isOwner: boolean
  myUserId?: string
}

export function GroupMemberList({ groupId, members, isOwner, myUserId }: Props) {
  const { labelOf } = useMeta()
  const [kickTarget, setKickTarget] = useState<FinanceGroupMember | null>(null)
  const mutation = $api.useMutation('delete', '/api/finance/groups/{id}/members/{userId}')

  function handleConfirmKick() {
    if (!kickTarget) return
    const label = memberLabel(kickTarget)
    mutation.mutate({ params: { path: { id: groupId, userId: kickTarget.userId } } }, {
      onSuccess: () => {
        toast.success(`${label}님을 추방했습니다`)
        setKickTarget(null)
      },
    })
  }

  return (
    <div className="space-y-2">
      {members.map((member) => (
        <div key={member.userId} className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate">{memberLabel(member)}</span>
            <Badge tone="neutral">{labelOf('financeGroupRoles', member.role)}</Badge>
            {member.userId === myUserId && <Badge tone="brand">나</Badge>}
          </div>
          {isOwner && member.userId !== myUserId && (
            <Button
              type="button"
              variant="destructive"
              aria-label={`${memberLabel(member)} 추방`}
              size="sm"
              onClick={() => setKickTarget(member)}
              disabled={mutation.isPending}
              focusableWhenDisabled
            >
              추방
            </Button>
          )}
        </div>
      ))}

      {/* 목록이 open state를 소유하고 다이얼로그는 순수 controlled 프레젠테이션만 담당한다 */}
      <ConfirmDialog
        open={kickTarget !== null}
        onOpenChange={(next) => { if (!next) setKickTarget(null) }}
        title={`${kickTarget ? memberLabel(kickTarget) : ''}님을 추방하시겠습니까?`}
        description="추방된 멤버는 이 그룹의 데이터에 더 이상 접근할 수 없습니다. 기존 데이터는 삭제되지 않고 남은 멤버가 계속 볼 수 있습니다."
        confirmLabel="추방"
        onConfirm={handleConfirmKick}
        pending={mutation.isPending}
      />
    </div>
  )
}
