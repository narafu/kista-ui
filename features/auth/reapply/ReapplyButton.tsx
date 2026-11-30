'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useQueryClient } from '@tanstack/react-query'
import { reapply } from '@entities/user'
import { $api } from '@shared/api/client'
import { ApiError, apiMsg } from '@shared/lib/api-client'
import { remainingCooldownMinutes } from './cooldown'

export function ReapplyButton({ reapplyAvailableAt }: { reapplyAvailableAt?: string | null }) {
  const [isLoading, setIsLoading] = useState(false)
  const queryClient = useQueryClient()
  // 서버가 내려준 값에서 시작하고, 재신청 성공 뒤에는 /me로 새 쿨다운을 받아 바꾼다(승인 대기 화면은 토큰이 유효하다)
  const [availableAt, setAvailableAt] = useState(reapplyAvailableAt)
  const cooldownMinutes = remainingCooldownMinutes(availableAt)

  async function handleReapply() {
    if (cooldownMinutes > 0) {
      toast.error(`${cooldownMinutes}분 후 다시 요청할 수 있습니다`)
      return
    }
    setIsLoading(true)
    try {
      await reapply()
    } catch (err) {
      toast.error(err instanceof ApiError ? apiMsg(err, '재신청에 실패했습니다') : '오류가 발생했습니다')
      setIsLoading(false)
      return
    }
    toast.success('승인 재신청을 완료했습니다')
    // 새 쿨다운은 /me에서 받는다 — 이 조회가 실패해도 재신청은 이미 됐으니 오류로 알리지 않는다(다음 /me 주기 조회가 채운다)
    const me = await queryClient.fetchQuery({ ...$api.queryOptions('get', '/api/auth/me'), staleTime: 0 }).catch(() => null)
    if (me) setAvailableAt(me.reapplyAvailableAt)
    setIsLoading(false)
  }

  return (
    <div className="mb-3">
      <Button
        variant="outline"
        size="form"
        className="w-full"
        onClick={handleReapply}
        disabled={isLoading}
      >
        {isLoading ? '신청 중…' : cooldownMinutes > 0 ? `${cooldownMinutes}분 후 재신청 가능` : '승인 재신청'}
      </Button>
    </div>
  )
}
