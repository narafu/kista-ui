import { useState } from 'react'
import { Switch } from '@/components/ui/switch'
import { $api } from '@shared/api/client'
import { ConfirmDialog } from '@shared/ui/ConfirmDialog'

interface Props {
  type: string
  label: string
  enabled: boolean
  /** 알림 수단이 꺼져 있으면 잠근다 — 이유는 수단 카드 아래에 보인다 */
  locked: boolean
  /** 주면 끌 때만 이 문구로 확인받는다 */
  confirmOff?: string
}

export function AdminNotificationTypeToggle({ type, label, enabled, locked, confirmOff }: Props) {
  const mutation = $api.useMutation('patch', '/api/admin/notification-settings/types/{type}')
  const [confirming, setConfirming] = useState(false)
  // 재조회가 끝날 때까지 pending이라 보낸 값을 그리면 깜빡이지 않고, 거절되면 서버 값으로 돌아온다
  const shown = mutation.isPending ? mutation.variables.body.enabled : enabled

  function handleToggle(next: boolean) {
    if (!next && confirmOff) {
      setConfirming(true)
      return
    }
    mutation.mutate({ params: { path: { type } }, body: { enabled: next } })
  }

  return (
    <>
      <Switch checked={shown && !locked} onCheckedChange={handleToggle} disabled={mutation.isPending || locked} aria-label={label} />
      {confirmOff && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`${label} 알림을 끄시겠습니까?`}
          description={confirmOff}
          mutation={mutation}
          variables={{ params: { path: { type } }, body: { enabled: false } }}
          confirmLabel="끄기"
          pendingLabel="끄는 중…"
        />
      )}
    </>
  )
}
