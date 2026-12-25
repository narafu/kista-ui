'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { $api } from '@shared/api/client'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Button } from '@/components/ui/button'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { LoadingRow } from '@shared/ui/LoadingRow'
import { SectionError } from '@shared/ui/SectionError'
import { useConfirmDialog } from '@shared/lib/hooks/use-confirm-dialog'
import { AcceptInvitationForm } from './AcceptInvitationForm'
import { GroupMemberList } from './GroupMemberList'
import { InviteDialog } from './InviteDialog'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'

interface GroupSectionProps {
  groupId: string
  myUserId?: string
  onInvite: () => void
}

function InviteButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="brand-soft" size="sm" className="gap-1.5" aria-haspopup="dialog" onClick={onClick}>
      <Plus className="size-3.5" />
      초대 코드 발급
    </Button>
  )
}

// 그룹은 생성/삭제/이름변경 API가 없다 — 초대 발급으로만 생긴다(무그룹 유저가 초대를 발급하면
// kista-api가 그 자리에서 새 그룹을 만들고 본인을 OWNER로 등록한다). 멤버 조회는 이 컴포넌트가
// 한 번만 수행해 GroupMemberList에는 결과를 그대로 내려준다.
function GroupSection({ groupId, myUserId, onInvite }: GroupSectionProps) {
  const membersQuery = $api.useQuery('get', '/api/finance/groups/{id}/members', { params: { path: { id: groupId } } })
  const members = membersQuery.data?.items ?? []
  const isOwner = members.some((m) => m.userId === myUserId && m.role === 'OWNER')

  const leaveDialog = useConfirmDialog<true>()
  const leaveMutation = $api.useMutation('delete', '/api/finance/groups/{id}/members/{userId}')

  function handleLeave() {
    if (!myUserId) return
    leaveMutation.mutate({ params: { path: { id: groupId, userId: myUserId } } }, {
      onSuccess: () => {
        toast.success('그룹에서 탈퇴했습니다')
        leaveDialog.close()
      },
    })
  }

  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold">멤버</p>
      {/* 멤버 조회 실패를 "멤버 없음·초대 권한 없음"으로 조용히 보이지 않도록 구분한다 */}
      <AsyncSection data={membersQuery.data} isError={membersQuery.isError} error={membersQuery.error} errorMessage="멤버 목록을 불러오지 못했습니다." fallbackClassName="min-h-40">
        {() => <GroupMemberList groupId={groupId} members={members} isOwner={isOwner} myUserId={myUserId} />}
      </AsyncSection>

      <div className="flex gap-2">
        {isOwner && <InviteButton onClick={onInvite} />}
        {myUserId && (
          <Button
            type="button"
            variant="destructive"
            onClick={() => leaveDialog.request(true)}
            disabled={leaveMutation.isPending}
          >
            {leaveMutation.isPending ? '탈퇴 중…' : '그룹 탈퇴'}
          </Button>
        )}
      </div>

      <LeaveGroupDialog
        open={leaveDialog.open}
        onOpenChange={leaveDialog.onOpenChange}
        memberCount={membersQuery.data?.items.length}
        isPending={leaveMutation.isPending}
        onConfirm={handleLeave}
      />
    </div>
  )
}

export function GroupManager() {
  const { data, isError, error } = $api.useQuery('get', '/api/finance/groups')
  const groups = data?.items
  const { data: me } = $api.useQuery('get', '/api/auth/me')
  // 1인 1그룹 정책 — groups는 0개(개인) 또는 1개(그룹 소속)뿐이다.
  const group = groups?.[0]
  const inviteGroupId = group?.id ?? me?.id
  const [inviteOpen, setInviteOpen] = useState(false)

  // 소속 여부를 모르는 동안(로딩·실패)에는 무그룹 전용 UI(초대 코드 참여)를 띄우지 않는다 —
  // 그룹 소속 사용자에게 다른 그룹 참여 폼이 잠깐 보이거나 실패 시 남는 것을 막는다.
  if (!groups) {
    return (
      <Surface as="section" aria-labelledby="financeGroupTitle" className="space-y-4">
        <SectionTitle id="financeGroupTitle">그룹</SectionTitle>
        {isError ? <SectionError frame="inset" message="그룹 정보를 불러오지 못했습니다." error={error} /> : <LoadingRow />}
      </Surface>
    )
  }

  return (
    <Surface as="section" aria-labelledby="financeGroupTitle" className="space-y-6">
      <SectionTitle id="financeGroupTitle">그룹</SectionTitle>
      {group && (
        <GroupSection groupId={group.id} myUserId={me?.id} onInvite={() => setInviteOpen(true)} />
      )}
      {!group && me?.id && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">아직 소속된 그룹이 없습니다. 초대 코드를 발급하면 그룹이 만들어집니다.</p>
          <InviteButton onClick={() => setInviteOpen(true)} />
        </div>
      )}

      {/* 1인 1그룹 정책상 이미 그룹에 소속돼 있으면 다른 그룹 초대를 수락할 수 없다(서버가 거부) —
          그룹이 없을 때만 노출한다. */}
      {!group && (
        <div className="border-t border-border pt-6">
          <AcceptInvitationForm />
        </div>
      )}

      {inviteGroupId && <InviteDialog groupId={inviteGroupId} open={inviteOpen} onOpenChange={setInviteOpen} />}
    </Surface>
  )
}

interface LeaveGroupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 멤버 수 — 아직 모르면(로딩·실패) undefined */
  memberCount: number | undefined
  isPending: boolean
  onConfirm: () => void
}

// 1인 1그룹 정책으로 개인 그룹 개념 자체가 사라져 GroupSection은 실제 그룹에 소속된 경우에만
// 렌더된다 — 이 다이얼로그도 항상 실제 그룹 탈퇴 상황에서만 열린다.
// 탈퇴해도 그룹에 공유한 데이터의 group_id는 이관되지 않는다(kista-api leaveGroup) —
// 본인은 더 이상 조회할 수 없고 남은 멤버는 계속 조회한다. 마지막 멤버가 나가면 서버가 그룹을 지워 아무도 조회할 수 없다.
function leaveDescription(memberCount: number | undefined): string {
  if (memberCount === undefined) return '탈퇴하면 이 그룹에 공유한 데이터를 더 이상 볼 수 없습니다. 남은 멤버가 없으면 그룹이 없어지고, 그룹에 저장한 기록은 아무도 다시 볼 수 없습니다.'
  if (memberCount <= 1) return '마지막 멤버라 탈퇴하면 그룹이 없어지고, 그룹에 저장한 기록은 아무도 다시 볼 수 없습니다. 남길 기록은 먼저 개인 소유로 되돌리세요.'
  return '탈퇴하면 이 그룹에 공유한 데이터를 더 이상 볼 수 없습니다. 데이터 자체는 삭제되지 않고 남은 멤버가 계속 볼 수 있습니다.'
}

function LeaveGroupDialog({ open, onOpenChange, memberCount, isPending, onConfirm }: LeaveGroupDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="그룹에서 탈퇴하시겠습니까?"
      description={leaveDescription(memberCount)}
      confirmLabel="탈퇴"
      onConfirm={onConfirm}
      pending={isPending}
    />
  )
}
