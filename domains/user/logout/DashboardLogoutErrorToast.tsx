'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'

const ERROR_MESSAGES: Record<string, string> = {
  token_blacklisted: '로그아웃된 토큰입니다. 다시 로그인해주세요.',
}

function DashboardLogoutErrorToastContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const error = searchParams.get('error')

  useEffect(() => {
    if (!error) return
    const message = Object.hasOwn(ERROR_MESSAGES, error) ? ERROR_MESSAGES[error] : '세션이 만료되어 로그아웃되었습니다. 다시 로그인해주세요.'
    // id: 쿼리를 지우기 전에 effect가 다시 돌아도 한 번만 보인다
    toast.error(message, { id: 'logout-reason' })
    // 토스트 표시 후 error 쿼리 파라미터만 제거하는 용도
    router.replace('/dashboard')
  }, [error, router])

  return null
}

export function DashboardLogoutErrorToast() {
  return (
    <Suspense fallback={null}>
      <DashboardLogoutErrorToastContent />
    </Suspense>
  )
}
