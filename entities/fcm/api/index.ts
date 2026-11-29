import { getToken } from 'firebase/messaging'
import { getFirebaseMessaging } from '@shared/lib/firebase'
import { clientFetch, jsonBody } from '@shared/lib/api-client'

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? ''
const SW_PATH = '/firebase-messaging-sw.js'

export type PushRegistration = 'registered' | 'denied' | 'unsupported' | 'token-failed' | 'register-failed'

// 등록에 성공한 토큰 — 끄기 때 새 권한 요청 없이 서버 토큰을 지우는 데 쓴다
let cachedToken: string | null = null

function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator
}

// 알림 권한 확인은 이 파일 한 곳에서만 한다
export function hasPushPermission(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted'
}

// 권한 확인 → 서비스 워커 등록 → 토큰 발급 → 서버 등록.
// prompt=false면 이미 허용된 기기에서만 진행한다(권한 팝업 없음, 미허용이면 'denied').
export async function ensurePushRegistered({ prompt }: { prompt: boolean }): Promise<PushRegistration> {
  if (!isPushSupported()) return 'unsupported'
  if (!prompt && !hasPushPermission()) return 'denied'

  const messaging = getFirebaseMessaging()
  if (!messaging) return 'token-failed'

  // iOS Safari 사용자 제스처 보존: requestPermission이 첫 await여야 한다. SW 등록은 promise만 시작해
  // 권한 다이얼로그 대기 중에 설치가 끝나게 한다.
  // 실패는 null로 받아 권한 거부로 일찍 끝나도 처리되지 않은 rejection이 남지 않게 한다
  const swReg = navigator.serviceWorker.register(SW_PATH).catch(() => null)
  if (prompt) {
    const permission = await Notification.requestPermission()
    // 팝업을 그냥 닫은 'default'는 차단이 아니다 — 기존처럼 토큰 발급 실패로 알린다(다음 선택에서 다시 묻는다)
    if (permission === 'denied') return 'denied'
    if (permission !== 'granted') return 'token-failed'
  }
  const registration = await swReg
  if (!registration) return 'token-failed'

  let token: string
  try {
    token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
  } catch (error) {
    console.error('FCM 토큰 발급 실패:', error)
    return 'token-failed'
  }
  if (!token) return 'token-failed'

  try {
    await clientFetch<void>('/api/fcm/tokens', jsonBody('POST', { token, platform: 'WEB' }))
  } catch {
    return 'register-failed'
  }
  cachedToken = token
  return 'registered'
}

// 알림 끄기 때 서버 토큰 삭제 — best-effort(예외 삼킴). 권한이 허용된 기기가 아니면 아무것도 하지 않는다(새 권한 요청 금지).
export async function unregisterPush(): Promise<void> {
  try {
    let token = cachedToken
    if (!token) {
      if (!isPushSupported() || !hasPushPermission()) return
      // 이 기기에 이미 있는 구독만 지운다 — 없는데 getToken을 부르면 지우려고 새 구독을 만든다
      const registration = await navigator.serviceWorker.getRegistration(SW_PATH)
      if (!registration || !(await registration.pushManager.getSubscription())) return
      const messaging = getFirebaseMessaging()
      if (!messaging) return
      token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
    }
    if (!token) return
    await clientFetch<void>(`/api/fcm/tokens/${encodeURIComponent(token)}`, { method: 'DELETE' })
    cachedToken = null
  } catch {}
}
