'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { $api } from '@shared/api/client'

// Firebase 코드는 푸시 채널 사용자만, 화면이 뜬 뒤에 받는다 — 레이아웃에서 정적으로 가져오면 모든 화면의 첫 코드에 실린다
async function loadProviders() {
  const [{ FcmAutoRegister }, { FcmForegroundListener }] = await Promise.all([
    import('@domains/user/fcm/providers/FcmAutoRegister'),
    import('@domains/user/fcm/providers/FcmForegroundListener'),
  ])
  return { FcmAutoRegister, FcmForegroundListener }
}

// 받기 전에는 null이라 hydrate 때 서버 HTML(me를 모른 채 비워 그린다)과 어긋나지 않는다.
// 그리는 것이 없는 기능이라 실패해도 화면에 알리지 않고, 화면을 옮기거나 연결이 돌아올 때 다시 받는다.
// dynamic()은 한 번의 실패를 새로고침 전까지 기억해 푸시 등록과 앱 안 알림이 조용히 꺼진다
function useFcmProviders(enabled: boolean) {
  const pathname = usePathname()
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof loadProviders>> | null>(null)
  const needsLoad = enabled && !providers
  useEffect(() => {
    if (!needsLoad) return
    let active = true
    const load = () => { loadProviders().then((next) => { if (active) setProviders(next) }, () => {}) }
    load()
    window.addEventListener('online', load)
    return () => {
      active = false
      window.removeEventListener('online', load)
    }
  }, [needsLoad, pathname])
  return enabled ? providers : null
}

// notificationChannel을 레이아웃 SSR getMe 대신 canonical me query에서 소비한다.
export function FcmBridge() {
  const { data: me } = $api.useQuery('get', '/api/auth/me')
  const channel = me?.notificationChannel
  const providers = useFcmProviders(channel === 'FCM' || channel === 'ALL')
  if (!providers || !channel) return null
  return (
    <>
      <providers.FcmAutoRegister notificationChannel={channel} />
      <providers.FcmForegroundListener />
    </>
  )
}
