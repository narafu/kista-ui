import { getToken } from 'firebase/messaging'
import { getFirebaseMessaging } from '@shared/lib/firebase'
import { api } from '@shared/api/client'
import { FIREBASE_VAPID_KEY } from '@shared/lib/env'

const SW_PATH = '/firebase-messaging-sw.js'

// needs-prompt: prompt=false인데 아직 권한을 묻지 않은(default) 기기 — 사용자 제스처로 다시 호출해야 한다
export type PushRegistration = 'registered' | 'denied' | 'needs-prompt' | 'unsupported' | 'token-failed' | 'register-failed'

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
// prompt=false면 이미 허용된 기기에서만 진행한다(권한 팝업 없음, 차단이면 'denied', 미결정이면 'needs-prompt').
export async function ensurePushRegistered({ prompt }: { prompt: boolean }): Promise<PushRegistration> {
  if (!isPushSupported()) return 'unsupported'
  if (!prompt && !hasPushPermission()) return Notification.permission === 'denied' ? 'denied' : 'needs-prompt'

  // iOS Safari 사용자 제스처 보존: requestPermission이 첫 await여야 한다. Messaging 지원 확인과 SW 등록은
  // promise만 시작해 권한 다이얼로그 대기 중에 끝나게 한다.
  // 실패는 null로 받아 권한 거부로 일찍 끝나도 처리되지 않은 rejection이 남지 않게 한다
  const messagingP = getFirebaseMessaging()
  const swReg = navigator.serviceWorker.register(SW_PATH).catch(() => null)
  if (prompt) {
    const permission = await Notification.requestPermission()
    // 팝업을 그냥 닫은 'default'는 차단이 아니다 — 기존처럼 토큰 발급 실패로 알린다(다음 선택에서 다시 묻는다)
    if (permission === 'denied') return 'denied'
    if (permission !== 'granted') return 'token-failed'
  }
  const messaging = await messagingP
  if (!messaging) return 'token-failed'
  const registration = await swReg
  if (!registration) return 'token-failed'

  let token: string
  try {
    token = await getToken(messaging, { vapidKey: FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration })
  } catch (error) {
    console.error('FCM 토큰 발급 실패:', error)
    return 'token-failed'
  }
  if (!token) return 'token-failed'

  try {
    await api.POST('/api/fcm/tokens', { body: { token, platform: 'WEB' } })
  } catch {
    return 'register-failed'
  }
  cachedToken = token
  return 'registered'
}

// iPadOS 13+는 UA가 Macintosh라 터치 지원으로 가른다
function isIos(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

// iOS·iPadOS는 16.4+에서 홈 화면에 추가한 웹앱으로 열 때만 푸시가 된다(Safari 탭·iOS Chrome 불가)
function unsupportedMessage(): string {
  if (!isIos()) return '이 브라우저에서는 푸시 알림이 지원되지 않습니다. 최신 Chrome·Edge·Safari(macOS 13 이상)를 이용해주세요.'
  if (!isStandalone()) return 'iPhone·iPad는 홈 화면에 추가한 앱에서만 푸시 알림을 받을 수 있습니다. Safari 공유 버튼 → 홈 화면에 추가 후 홈 화면 아이콘으로 열어주세요.'
  return 'iOS 16.4 이상에서 푸시 알림을 받을 수 있습니다. 기기를 업데이트해주세요.'
}

const PUSH_FAILURE_MESSAGES: Record<Exclude<PushRegistration, 'registered' | 'unsupported'>, string> = {
  denied: '알림이 차단되어 있습니다. 브라우저 설정 > 알림에서 허용 후 다시 시도해주세요.',
  'needs-prompt': '푸시 알림 권한이 필요합니다. 알림 설정에서 푸시 알림을 다시 선택해주세요.',
  'token-failed': '푸시 알림 토큰 발급에 실패했습니다. 잠시 후 다시 시도해주세요.',
  'register-failed': '푸시 알림 등록에 실패했습니다',
}

export function pushFailureMessage(result: Exclude<PushRegistration, 'registered'>): string {
  return result === 'unsupported' ? unsupportedMessage() : PUSH_FAILURE_MESSAGES[result]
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
      const messaging = await getFirebaseMessaging()
      if (!messaging) return
      token = await getToken(messaging, { vapidKey: FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration })
    }
    if (!token) return
    await api.DELETE('/api/fcm/tokens/{token}', { params: { path: { token } } })
    cachedToken = null
  } catch {}
}
