import { getToken, onRegistered, register, unregister, type Messaging } from 'firebase/messaging'
import { getFirebaseMessaging } from '@shared/lib/firebase'
import { api } from '@shared/api/client'
import { FIREBASE_VAPID_KEY } from '@shared/lib/env'

const SW_PATH = '/firebase-messaging-sw.js'

// needs-prompt: prompt=false인데 아직 권한을 묻지 않은(default) 기기 — 사용자 제스처로 다시 호출해야 한다
export type PushRegistration = 'registered' | 'denied' | 'needs-prompt' | 'unsupported' | 'token-failed' | 'register-failed'

// 이 기기가 등록한 FID. 값이 있으면 토큰에서 FID로 전환을 마친 기기다
const FID_KEY = 'kista-push-fid'
// FID로 바꾸기 전에 서버에 등록했던 토큰
const LEGACY_TOKEN_KEY = 'kista-push-legacy-token'
// FID가 바뀐 뒤 서버에서 아직 지우지 못한 이전 FID들(쉼표로 잇는다). 남으면 로그아웃·끄기 뒤에도 이 기기로 알림이 올 수 있다
const PREVIOUS_FIDS_KEY = 'kista-push-previous-fids'

// 서비스 워커가 끝내 활성화되지 않으면 ready가 끝나지 않는다
const SW_READY_TIMEOUT_MS = 10_000

// 이번 방문에 등록한 FID — 끌 때 권한·구독을 다시 확인하지 않고 지운다
let registeredFid: string | null = null
let fidUpload: Promise<unknown> = Promise.resolve()
let pendingUpload: Promise<unknown> | null = null
let registering: Promise<PushRegistration> | null = null
// 진행 중인 SDK register — 끈 뒤에 끝나면 Firebase 등록이 되살아난다
let sdkRegister: Promise<unknown> | null = null
// 끌 때마다 올린다 — 그 전에 시작한 등록은 서버에 보내지 않는다
let unregisterCount = 0
let unregistering: Promise<unknown> = Promise.resolve()
// localStorage에 쓰지 못한 값
const unsaved = new Map<string, string>()

function readStored(key: string): string | null {
  const value = unsaved.get(key)
  if (value !== undefined) return value
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    unsaved.delete(key)
  } catch {
    unsaved.set(key, value)
  }
}

const readPreviousFids = () => (readStored(PREVIOUS_FIDS_KEY) ?? '').split(',').filter(Boolean)

function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator
}

// 알림 권한 확인은 이 파일 한 곳에서만 한다
export function hasPushPermission(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted'
}

// 이 기기가 푸시를 받을 수 있는 상태인지 — 권한만 본다(등록은 FcmAutoRegister가 진입마다 맡는다)
export function devicePushState(): 'unsupported' | 'denied' | 'needs-prompt' | 'granted' {
  if (!isPushSupported()) return 'unsupported'
  if (hasPushPermission()) return 'granted'
  return Notification.permission === 'denied' ? 'denied' : 'needs-prompt'
}

// SDK 저장소를 직접 다룬다. SDK가 이름을 바꾸면 null이 된다(푸시 해지·옛 토큰 정리가 조용히 빠진다) —
// sdkStorage.test.ts가 설치된 @firebase/messaging에 이 이름이 있는지 확인해 SDK 갱신 PR에서 먼저 깨진다
export const FCM_SDK_STORAGE = {
  db: 'firebase-messaging-database',
  tokenStore: 'firebase-messaging-store',
  fidStore: 'firebase-messaging-fid-registration-store',
} as const
const { db: SDK_DB, tokenStore: SDK_TOKEN_STORE, fidStore: SDK_FID_STORE } = FCM_SDK_STORAGE

function withSdkStore<T>(name: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const open = indexedDB.open(SDK_DB)
    // DB가 없으면 만들지 않는다 — 빈 DB가 있으면 SDK가 자기 저장소를 만들지 못한다
    open.onupgradeneeded = () => open.transaction?.abort()
    open.onerror = () => resolve(null)
    open.onsuccess = () => {
      const db = open.result
      try {
        const request = run(db.transaction(name, mode).objectStore(name))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
      db.close() // 진행 중인 작업은 끝까지 돈다
    }
  })
}

// 전환한 기기에 토큰이 있으면 되돌린 옛 ui가 만든 것이고, 값이 전과 다르다. getToken은 없을 때 새로 만들어 물어볼 수 없다
const readSdkToken = async (): Promise<string | null> =>
  (await withSdkStore(SDK_TOKEN_STORE, 'readonly', (store) => store.getAll()))?.[0]?.token ?? null

// 이 기기의 옛 토큰을 읽어 저장해 둔다. SDK의 register가 자기 저장소의 토큰을 지우므로 그 전에 불러야 한다.
// 옛 토큰이 없는 기기(전환을 마쳤거나 구독이 없는 새 기기)에서 getToken을 부르면 필요 없는 토큰이 새로 생긴다
async function saveLegacyToken(messaging: Messaging, registration: ServiceWorkerRegistration): Promise<void> {
  const sdkToken = await readSdkToken().catch(() => null)
  if (readStored(FID_KEY) && !sdkToken) return
  if (!(await registration.pushManager.getSubscription())) return
  // 서버에 등록된 것은 저장소의 토큰이다. getToken은 오래된 토큰을 갱신해 다른 값을 줄 수 있어 저장소를 못 읽을 때만 쓴다
  const token = sdkToken ?? (await getToken(messaging, { vapidKey: FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration }))
  if (token) store(LEGACY_TOKEN_KEY, token)
}

const deleteInstallation = (fid: string) => api.DELETE('/api/fcm/installations/{fid}', { params: { path: { fid } } })

// 옛 토큰이 서버에 남으면 알림이 두 번 오므로 매번 함께 보낸다
async function uploadFid(fid: string): Promise<void> {
  const replacedToken = readStored(LEGACY_TOKEN_KEY) ?? undefined
  await api.POST('/api/fcm/installations', { body: { fid, platform: 'WEB', replacedToken } })
  // 실패하면 값이 남아 다음 등록이 다시 지운다
  for (const previous of readPreviousFids()) {
    deleteInstallation(previous)
      .then(() => store(PREVIOUS_FIDS_KEY, readPreviousFids().filter((f) => f !== previous).join(',')))
      .catch(() => {})
  }
}

// SDK가 register를 부를 때마다, 그리고 FID가 바뀔 때 부른다
function handleFid(fid: string, startedAt: number) {
  const lastFid = readStored(FID_KEY)
  if (lastFid && lastFid !== fid) store(PREVIOUS_FIDS_KEY, [...readPreviousFids(), lastFid].filter((f) => f !== fid).join(','))
  registeredFid = fid
  store(FID_KEY, fid)
  if (startedAt !== unregisterCount) return
  const upload = uploadFid(fid)
  fidUpload = pendingUpload = upload
  // FID 변경으로 불리면 기다리는 곳이 없다 — 실패는 다음 방문의 등록이 다시 보낸다
  upload.catch(() => {}).finally(() => {
    if (pendingUpload === upload) pendingUpload = null
  })
}

async function registerFid(messaging: Messaging, registration: ServiceWorkerRegistration, startedAt: number): Promise<PushRegistration> {
  // 끄자마자 다시 켜면 늦은 삭제가 새 등록을 지울 수 있어 끄기가 끝나기를 기다린다
  await unregistering
  // 못 읽어도 FID 등록은 진행한다
  await saveLegacyToken(messaging, registration).catch(() => {})
  // SDK의 handler는 하나뿐이라, 그사이 껐다 켠 새 등록의 handler를 덮으면 안 된다
  if (startedAt !== unregisterCount) return 'token-failed'
  try {
    // onRegistered를 먼저 걸지 않으면 register가 예외를 던진다
    onRegistered(messaging, (fid) => handleFid(fid, startedAt))
    const current = register(messaging, { vapidKey: FIREBASE_VAPID_KEY, serviceWorkerRegistration: registration }).finally(() => {
      if (sdkRegister === current) sdkRegister = null
    })
    sdkRegister = current
    await current
  } catch (error) {
    console.error('FCM 기기 등록 실패:', error)
    return 'token-failed'
  }
  if (startedAt !== unregisterCount) return 'token-failed'

  try {
    await fidUpload
  } catch {
    return 'register-failed'
  }
  return 'registered'
}

function serviceWorkerReady(): Promise<ServiceWorkerRegistration | null> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), SW_READY_TIMEOUT_MS)),
  ])
}

// 권한 확인 → 서비스 워커 등록 → FID 발급 → 서버 등록.
// prompt=false면 이미 허용된 기기에서만 진행한다(권한 팝업 없음, 차단이면 'denied', 미결정이면 'needs-prompt').
export async function ensurePushRegistered({ prompt }: { prompt: boolean }): Promise<PushRegistration> {
  if (!isPushSupported()) return 'unsupported'
  if (!prompt && !hasPushPermission()) return Notification.permission === 'denied' ? 'denied' : 'needs-prompt'

  const startedAt = unregisterCount
  // iOS Safari 사용자 제스처 보존: requestPermission이 첫 await여야 한다. Messaging 지원 확인과 SW 등록은
  // promise만 시작해 권한 다이얼로그 대기 중에 끝나게 한다.
  // 실패는 null로 받아 권한 거부로 일찍 끝나도 처리되지 않은 rejection이 남지 않게 한다
  const messagingP = getFirebaseMessaging()
  // 새 기기는 register()가 활성화 전에 끝나고, 그때 구독하면 브라우저가 거절한다 — ready로 활성화까지 기다린다
  const swReg = navigator.serviceWorker.register(SW_PATH).then(serviceWorkerReady).catch(() => null)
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
  if (startedAt !== unregisterCount) return 'token-failed'

  // 자동 등록과 설정 화면이 겹치면 하나를 함께 기다린다 — 나란히 돌면 앞의 register가 만든 구독을 보고 뒤가 getToken으로 새 토큰을 만든다
  if (registering) return registering
  const current = registerFid(messaging, registration, startedAt).finally(() => {
    if (registering === current) registering = null
  })
  registering = current
  return current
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
  'needs-prompt': '푸시 알림 권한이 필요합니다. 설정의 알림 수단에서 이 기기를 켜주세요.',
  'token-failed': '푸시 알림 토큰 발급에 실패했습니다. 잠시 후 다시 시도해주세요.',
  'register-failed': '푸시 알림 등록에 실패했습니다',
}

export function pushFailureMessage(result: Exclude<PushRegistration, 'registered'>): string {
  return result === 'unsupported' ? unsupportedMessage() : PUSH_FAILURE_MESSAGES[result]
}

// 알림 끄기·로그아웃 때 서버와 Firebase에서 이 기기를 지운다 — best-effort(예외 삼킴).
// 둘을 나란히 지운다. 서버 삭제가 실패하거나 멈춰도 Firebase 해지가 끝나면 이 기기의 FID로는 알림이 오지 않는다.
// 서버에 옛 토큰이 남은 기기는 서버 삭제만 그 토큰을 지운다.
// 새 권한 요청·새 구독은 하지 않는다
export function unregisterPush(): Promise<void> {
  unregisterCount++
  registering = null
  const device = findThisDevice()
  const done = Promise.all([deleteAroundUpload(device), device.then(revokeRegistration)]).then(() => {})
  // 진행 중이던 SDK 등록은 해지보다 늦게 끝날 수 있어 끝난 뒤 한 번 더 해지한다. 로그아웃은 이를 기다리지 않고, 다시 켜는 등록만 기다린다
  const late = sdkRegister?.catch(() => {}).then(revokeRegistration)
  unregistering = Promise.all([unregistering, done, late])
  return done
}

// SDK의 register는 저장된 등록 기록이 7일 안이면 재등록을 건너뛴다. 기록이 남은 채 해지되면 다시 로그인해도 푸시가 오지 않는다.
// - unregister는 해지 응답을 받은 뒤에야 기록을 지운다. 그 전에 페이지가 이동할 수 있어 요청보다 먼저 지운다(기록이 없으면 현재 FID로 해지한다)
// - PushSubscription.unsubscribe()는 기록을 지우지 않으므로 부르지 않는다
async function revokeRegistration(): Promise<void> {
  if (!readStored(FID_KEY)) return // FID로 전환하지 않은 기기
  await withSdkStore(SDK_FID_STORE, 'readwrite', (store) => store.clear()).catch(() => {})
  try {
    const messaging = await getFirebaseMessaging()
    if (messaging) await unregister(messaging)
  } catch {}
}

async function deleteAroundUpload(device: Promise<boolean>): Promise<void> {
  // 아는 값은 바로 지운다 — 로그아웃은 오래 기다려 주지 않는다. 이미 보낸 등록 요청은 삭제보다 늦게 반영될 수 있어 끝난 뒤 한 번 더 지운다
  const uploadInFlight = pendingUpload
  if (await device) await deleteFromServer()
  if (!uploadInFlight) return
  await uploadInFlight.catch(() => {})
  await deleteFromServer()
}

// 서버에서 지울 등록이 있는 기기인지 본다. 해지가 SDK 저장소의 옛 토큰을 지우므로 그 전에 읽어 둔다
async function findThisDevice(): Promise<boolean> {
  if (registeredFid) return true
  try {
    if (!isPushSupported() || !hasPushPermission()) return false
    const registration = await navigator.serviceWorker.getRegistration(SW_PATH)
    if (!registration || !(await registration.pushManager.getSubscription())) return false
    const messaging = await getFirebaseMessaging()
    if (messaging) await saveLegacyToken(messaging, registration).catch(() => {})
    return true
  } catch {
    return false
  }
}

async function deleteFromServer(): Promise<void> {
  const fid = registeredFid ?? readStored(FID_KEY)
  // 전환한 기기도 FID 등록이 실패했거나 옛 ui가 다시 등록했으면 서버에 옛 토큰이 남아 있을 수 있다
  const token = readStored(LEGACY_TOKEN_KEY)
  await Promise.allSettled([
    ...readPreviousFids().map(deleteInstallation),
    fid && deleteInstallation(fid),
    token && api.DELETE('/api/fcm/tokens/{token}', { params: { path: { token } } }),
  ])
}
