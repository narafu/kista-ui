'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { reapply } from '@domains/user/api'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { $api } from '@shared/api/client'
import { apiMsg } from '@shared/api/errors'
import { Spinner } from '@shared/ui/Spinner'
import { useCooldownMinutes } from './useCooldownMinutes'

function formatCooldown(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${[h > 0 && `${h}시간`, m > 0 && `${m}분`].filter(Boolean).join(' ')} 후 재신청 가능`
}

interface Props {
  /** 재신청에 성공하면 갈 화면. 없으면 그대로 머문다(승인 대기 화면) */
  redirectTo?: string
  variant?: 'default' | 'outline'
}

/** 승인 대기·반려 화면의 재신청 버튼. 대기 시간은 /me에서 읽고, 조회 전이거나 실패하면 서버 거절에 맡긴다 */
export function ReapplyButton({ redirectTo, variant }: Props) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: me } = $api.useQuery('get', '/api/auth/me')
  const cooldownMinutes = useCooldownMinutes(me?.reapplyAvailableAt)

  // reapply는 AT 갱신까지 묶은 함수라 $api mutation이 아니다 — 전역 실패 토스트·무효화 대상이 아니어서 여기서 한다
  const mutation = useMutation({
    mutationFn: reapply,
    onSuccess: async () => {
      toast.success('승인 재신청을 완료했습니다')
      await invalidateApiPaths(queryClient, ['/api/auth/me'], { exact: true })
      if (redirectTo) router.push(redirectTo)
    },
    onError: (err) => { toast.error(apiMsg(err, '재신청하지 못했습니다. 잠시 후 다시 시도해주세요.')) },
  })

  return (
    <Button
      variant={variant}
      size="form"
      className="w-full"
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending || cooldownMinutes > 0}
      focusableWhenDisabled
    >
      {mutation.isPending ? <><Spinner size={18} />재신청 중…</> : cooldownMinutes > 0 ? formatCooldown(cooldownMinutes) : '승인 재신청'}
    </Button>
  )
}
