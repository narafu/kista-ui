'use client'

import { useState } from 'react'
import { logout } from '@shared/lib/auth/browserSession'
import { buttonVariants } from '@/components/ui/button-variants'

const PUSH_CLEANUP_TIMEOUT_MS = 3000

// 이 기기의 푸시 토큰을 지운다 — 남겨 두면 공용 PC에서 다음 사람이 이 계정의 매매 알림을 받는다. 삭제에 AT가 필요해 세션을 끝내기 전에 한다.
// 실패하거나 멈춰도 로그아웃은 막지 않는다. firebase는 누를 때만 받는다(대기·반려 화면은 푸시를 쓰지 않는다)
async function forgetThisDevice(): Promise<void> {
  const cleanup = import('@domains/user/fcm/api').then(({ unregisterPush }) => unregisterPush()).catch(() => {})
  await Promise.race([cleanup, new Promise((resolve) => setTimeout(resolve, PUSH_CLEANUP_TIMEOUT_MS))])
}

interface Props {
  className?: string
  children?: React.ReactNode
  'aria-label'?: string
}

export function LogoutButton({ className, children, 'aria-label': ariaLabel }: Props) {
  const [isLoading, setIsLoading] = useState(false)

  async function handleLogout() {
    if (isLoading) return
    setIsLoading(true)
    await logout(undefined, { withKakao: true, beforeEnd: forgetThisDevice })
  }

  // 호출부가 className으로 형태 전체를 정한다(사이드바 nav 행·헤더 아이콘 링크 클래스 등) — 공용 Button은
  // buttonVariants 기본(h-8·bg-primary)을 항상 병합해 그 형태가 깨지므로 raw button. 미지정 시만 outline sm
  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={isLoading}
      aria-label={ariaLabel}
      className={className ?? buttonVariants({ variant: 'outline', size: 'sm' })}
    >
      {children ?? (isLoading ? '로그아웃 중…' : '로그아웃')}
    </button>
  )
}
