import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { logout } from '@shared/lib/auth/browserSession'
import { pushFailureMessage } from './index'

const { sdkRegisterMock, sdkUnregisterMock, onRegisteredMock, getFirebaseMessagingMock } = vi.hoisted(() => ({
  sdkRegisterMock: vi.fn(),
  sdkUnregisterMock: vi.fn(),
  onRegisteredMock: vi.fn(),
  getFirebaseMessagingMock: vi.fn(),
}))

vi.mock('firebase/messaging', () => ({ register: sdkRegisterMock, unregister: sdkUnregisterMock, onRegistered: onRegisteredMock }))
vi.mock('@shared/lib/firebase', () => ({ getFirebaseMessaging: getFirebaseMessagingMock }))

const requestPermission = vi.fn()
const swRegister = vi.fn()
const getSubscription = vi.fn()
const getRegistration = vi.fn()
const registration = { pushManager: { getSubscription } }

let requests: ApiRequest[]
let failPost: boolean
let failDelete: boolean
let holdPost: Promise<void> | undefined
let holdDelete: Promise<void> | undefined
let currentFid: string
// SDK처럼 handler를 하나만 두고, 없으면 register가 던진다
let onFid: ((fid: string) => void) | null
let ensurePushRegistered: typeof import('./index').ensurePushRegistered
let unregisterPush: typeof import('./index').unregisterPush
let hasPushPermission: typeof import('./index').hasPushPermission

function stubBrowser(permission: string) {
  vi.stubGlobal('Notification', { permission, requestPermission })
  vi.stubGlobal('PushManager', {})
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: swRegister, getRegistration, ready: Promise.resolve(registration) } })
}

// SDK 저장소(IndexedDB)의 FID 등록 기록만 흉내 낸다
let sdkFidRecord: boolean
function stubSdkStore() {
  const later = <T extends object>(request: T & { onsuccess?: () => void }) => { queueMicrotask(() => request.onsuccess?.()); return request }
  const stores: Record<string, object> = {
    'firebase-messaging-fid-registration-store': { clear: () => { sdkFidRecord = false; return later({ result: undefined }) } },
  }
  const db = { transaction: () => ({ objectStore: (name: string) => stores[name] }), close: vi.fn() }
  vi.stubGlobal('indexedDB', { open: () => later({ result: db }) })
}

// 모듈 변수에 남은 FID를 비운다 — 새로고침한 페이지와 같다
async function reloadPage() {
  vi.resetModules()
  onFid = null
  ;({ ensurePushRegistered, unregisterPush, hasPushPermission } = await import('./index'))
  failPost = false
  failDelete = false
  holdPost = undefined
  holdDelete = undefined
  requests.length = 0
}

beforeEach(async () => {
  localStorage.clear()
  ;({ requests } = mockApi({
    'POST /api/fcm/installations': (async () => { await holdPost; return failPost ? apiError(500) : undefined }) as never,
    'DELETE /api/fcm/installations/{fid}': (async () => { await holdDelete; return failDelete ? apiError(500) : undefined }) as never,
  }))
  currentFid = 'fid-1'
  onRegisteredMock.mockReset().mockImplementation((_messaging, handler) => {
    onFid = handler
    return () => { onFid = null }
  })
  sdkRegisterMock.mockReset().mockImplementation(async () => {
    if (!onFid) throw new Error('messaging/invalid-on-registered-handler')
    onFid(currentFid)
  })
  sdkUnregisterMock.mockReset().mockResolvedValue(undefined)
  getFirebaseMessagingMock.mockReset().mockResolvedValue({})
  requestPermission.mockReset().mockResolvedValue('granted')
  swRegister.mockReset().mockResolvedValue(registration)
  getRegistration.mockReset().mockResolvedValue(registration)
  getSubscription.mockReset().mockResolvedValue(null)
  await reloadPage()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const POST_FID = { method: 'POST', path: '/api/fcm/installations' }

describe('푸시 등록', () => {
  it('prompt=true면 첫 await 전에 requestPermission이 이미 호출된다(iOS 사용자 제스처 보존)', () => {
    stubBrowser('default')
    void ensurePushRegistered({ prompt: true })
    expect(requestPermission).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['default', 'needs-prompt'],
    ['denied', 'denied'],
  ])('prompt=false이고 권한이 %s면 권한 요청·서버 호출 없이 %s', async (permission, expected) => {
    stubBrowser(permission)
    expect(await ensurePushRegistered({ prompt: false })).toBe(expected)
    expect(requestPermission).not.toHaveBeenCalled()
    expect(swRegister).not.toHaveBeenCalled()
    expect(requests).toHaveLength(0)
  })

  it('권한 팝업을 그냥 닫으면(default) 차단이 아니라 token-failed', async () => {
    stubBrowser('default')
    requestPermission.mockResolvedValue('default')
    expect(await ensurePushRegistered({ prompt: true })).toBe('token-failed')
    expect(requests).toHaveLength(0)
  })

  it('서비스 워커 등록이 실패하면 처리되지 않은 rejection 없이 token-failed', async () => {
    stubBrowser('granted')
    swRegister.mockRejectedValue(new Error('404'))
    expect(await ensurePushRegistered({ prompt: false })).toBe('token-failed')
    expect(sdkRegisterMock).not.toHaveBeenCalled()
  })

  it('서비스 워커가 활성화된 뒤에 구독한다', async () => {
    stubBrowser('granted')
    // 첫 방문의 register()는 설치 중인 등록을 돌려준다 — 이때 구독하면 브라우저가 거절한다
    swRegister.mockResolvedValue({ ...registration, installing: {} })
    await ensurePushRegistered({ prompt: false })
    expect(sdkRegisterMock.mock.calls[0][1].serviceWorkerRegistration).toBe(registration)
  })

  it('prompt=true에서 권한이 거부되면 denied', async () => {
    stubBrowser('default')
    requestPermission.mockResolvedValue('denied')
    expect(await ensurePushRegistered({ prompt: true })).toBe('denied')
    expect(requests).toHaveLength(0)
  })

  it('브라우저가 지원하지 않으면 unsupported', async () => {
    vi.stubGlobal('Notification', undefined)
    vi.stubGlobal('PushManager', undefined)
    delete (window as { Notification?: unknown }).Notification
    delete (window as { PushManager?: unknown }).PushManager
    expect(await ensurePushRegistered({ prompt: true })).toBe('unsupported')
  })

  it('구독이 있든 없든 FID만 보낸다(옛 토큰은 읽지도 보내지도 않는다)', async () => {
    stubBrowser('granted')
    expect(await ensurePushRegistered({ prompt: false })).toBe('registered')
    expect(requests.map((q) => q.body)).toEqual([{ fid: 'fid-1', platform: 'WEB' }])
    getSubscription.mockResolvedValue({})
    await reloadPage()
    expect(await ensurePushRegistered({ prompt: false })).toBe('registered')
    expect(requests.map((q) => q.body)).toEqual([{ fid: 'fid-1', platform: 'WEB' }])
  })

  it('옛 ui가 남긴 옛 토큰 값은 보내지 않고, FID 등록에 성공하면 지운다', async () => {
    stubBrowser('granted')
    localStorage.setItem('kista-push-legacy-token', 'old/token')
    failPost = true
    expect(await ensurePushRegistered({ prompt: false })).toBe('register-failed')
    expect(localStorage.getItem('kista-push-legacy-token')).toBe('old/token')
    await reloadPage()
    expect(await ensurePushRegistered({ prompt: false })).toBe('registered')
    expect(requests).toMatchObject([{ ...POST_FID, body: { fid: 'fid-1', platform: 'WEB' } }])
    expect(localStorage.getItem('kista-push-legacy-token')).toBeNull()
  })

  it('자동 등록과 설정 화면이 겹쳐 불러도 한 번만 등록한다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValueOnce(null).mockResolvedValue({}) // 첫 호출의 register가 구독을 만든다
    expect(await Promise.all([ensurePushRegistered({ prompt: false }), ensurePushRegistered({ prompt: true })])).toEqual(['registered', 'registered'])
    expect(requests).toHaveLength(1)
  })

  it('FID가 잇달아 바뀌면 지우지 못한 이전 FID를 모두 지운다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    failDelete = true
    currentFid = 'fid-2'
    await ensurePushRegistered({ prompt: false })
    failPost = true
    currentFid = 'fid-3'
    await ensurePushRegistered({ prompt: false })
    await reloadPage()
    await ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(requests.filter((q) => q.method === 'DELETE').map((q) => q.path).sort()).toEqual(['/api/fcm/installations/fid-1', '/api/fcm/installations/fid-2']))
    await reloadPage()
    await ensurePushRegistered({ prompt: false })
    expect(requests.map((q) => q.method)).toEqual(['POST'])
  })

  it('등록한 뒤 FID가 바뀌면 새 FID를 등록하고 이전 FID를 지운다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValue({})
    await ensurePushRegistered({ prompt: false })
    onFid?.('fid-2')
    await vi.waitFor(() => expect(requests).toHaveLength(3))
    expect(requests).toContainEqual(expect.objectContaining({ ...POST_FID, body: { fid: 'fid-2', platform: 'WEB' } }))
    expect(requests).toContainEqual(expect.objectContaining({ method: 'DELETE', path: '/api/fcm/installations/fid-1' }))
  })

  it('이전 FID는 새 FID 등록이 성공한 뒤에 지우고, 삭제가 실패하면 다음 방문에 다시 지운다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    await reloadPage()
    currentFid = 'fid-2'
    failPost = true
    await ensurePushRegistered({ prompt: false })
    expect(requests.map((q) => q.method)).toEqual(['POST'])
    await reloadPage()
    failDelete = true
    await ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(requests).toHaveLength(2))
    await reloadPage()
    await ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(requests.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/fcm/installations/fid-1' }))
    await reloadPage()
    await ensurePushRegistered({ prompt: false })
    expect(requests.map((q) => q.method)).toEqual(['POST'])
  })

  it('서비스 워커가 끝내 활성화되지 않으면 멈추지 않고 token-failed', async () => {
    stubBrowser('granted')
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: swRegister, getRegistration, ready: new Promise(() => {}) } })
    vi.useFakeTimers()
    try {
      const result = ensurePushRegistered({ prompt: false })
      await vi.advanceTimersByTimeAsync(10_000)
      expect(await Promise.race([result, Promise.resolve('pending')])).toBe('token-failed')
    } finally {
      vi.useRealTimers()
    }
  })

  it('FID 발급이 실패하면 token-failed', async () => {
    stubBrowser('granted')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    sdkRegisterMock.mockRejectedValue(new Error('boom'))
    expect(await ensurePushRegistered({ prompt: false })).toBe('token-failed')
    expect(requests).toHaveLength(0)
  })

  it('서버 등록이 실패하면 register-failed이고, 다음 방문에 다시 보낸다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValue({})
    failPost = true
    expect(await ensurePushRegistered({ prompt: false })).toBe('register-failed')
    await reloadPage()
    expect(await ensurePushRegistered({ prompt: false })).toBe('registered')
    expect(requests).toMatchObject([{ ...POST_FID, body: { fid: 'fid-1', platform: 'WEB' } }])
  })

  it('hasPushPermission은 granted일 때만 true', () => {
    stubBrowser('granted')
    expect(hasPushPermission()).toBe(true)
    stubBrowser('default')
    expect(hasPushPermission()).toBe(false)
  })
})

// 알림 끄기와 로그아웃이 같은 함수를 부른다
describe('unregisterPush', () => {
  const deletedPaths = () => requests.filter((r) => r.method === 'DELETE').map((r) => r.path).sort()

  it('이번 방문에 등록한 FID를 지운다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    await unregisterPush()
    expect(deletedPaths()).toEqual(['/api/fcm/installations/fid-1'])
  })

  it('등록 요청이 진행 중이면 바로 지우고, 요청이 끝난 뒤 한 번 더 지운다(뒤늦은 등록이 남지 않게)', async () => {
    stubBrowser('granted')
    let release = () => {}
    holdPost = new Promise((resolve) => { release = resolve })
    const registered = ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    const unregistered = unregisterPush()
    await vi.waitFor(() => expect(deletedPaths()).toHaveLength(1))
    release()
    await Promise.all([registered, unregistered])
    expect(deletedPaths()).toEqual(['/api/fcm/installations/fid-1', '/api/fcm/installations/fid-1'])
  })

  // 로그아웃은 정리를 3초만 기다린다
  it('FCM 등록이 끝나지 않아도 아는 FID를 바로 지우고, 늦게 받은 FID는 서버에 보내지 않는다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    getSubscription.mockResolvedValue({})
    await reloadPage()
    let finish = () => {}
    sdkRegisterMock.mockImplementation(() => new Promise<void>((resolve) => { finish = () => { onFid?.('fid-1'); resolve() } }))
    const registered = ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(sdkRegisterMock).toHaveBeenCalledTimes(2))
    await unregisterPush()
    expect(deletedPaths()).toEqual(['/api/fcm/installations/fid-1'])
    finish()
    expect(await registered).toBe('token-failed')
    expect(requests.map((q) => q.method)).toEqual(['DELETE'])
  })

  it('끄기가 끝나기 전에 다시 켜면 끄기를 마친 뒤 등록한다(늦은 삭제가 새 등록을 지우지 않게)', async () => {
    stubBrowser('granted')
    let release = () => {}
    holdPost = new Promise((resolve) => { release = resolve })
    const first = ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    const unregistered = unregisterPush()
    const second = ensurePushRegistered({ prompt: true })
    await vi.waitFor(() => expect(deletedPaths()).toHaveLength(1))
    release()
    await Promise.all([first, unregistered])
    expect(await second).toBe('registered')
    expect(requests.map((q) => q.method)).toEqual(['POST', 'DELETE', 'DELETE', 'POST'])
  })

  it('등록이 시작되기 전에 지우면 그 등록은 진행하지 않는다', async () => {
    stubBrowser('granted')
    let ready = (_messaging: object) => {}
    getFirebaseMessagingMock.mockReturnValueOnce(new Promise((resolve) => { ready = resolve }))
    const registered = ensurePushRegistered({ prompt: false })
    await unregisterPush()
    ready({})
    expect(await registered).toBe('token-failed')
    expect(requests).toHaveLength(0)
  })

  it('새로고침한 뒤에도 저장해 둔 FID를 지운다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    getSubscription.mockResolvedValue({})
    await reloadPage()
    await unregisterPush()
    expect(deletedPaths()).toEqual(['/api/fcm/installations/fid-1'])
  })

  it('FID 없이 구독만 남은 기기는 옛 토큰 값이 있어도 옛 경로를 부르지 않고 그 값만 지운다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValue({})
    localStorage.setItem('kista-push-legacy-token', 'old/token')
    await unregisterPush()
    expect(requests).toHaveLength(0)
    expect(sdkRegisterMock).not.toHaveBeenCalled()
    expect(localStorage.getItem('kista-push-legacy-token')).toBeNull()
  })

  it('FID 서버 등록이 실패했던 기기도 그 FID를 지운다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValue({})
    failPost = true
    await ensurePushRegistered({ prompt: false })
    await unregisterPush()
    expect(deletedPaths()).toEqual(['/api/fcm/installations/fid-1'])
  })

  it('끈 뒤에 FID가 바뀌어도 다시 등록하지 않는다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    await unregisterPush()
    requests.length = 0
    onFid?.('fid-2')
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(requests).toHaveLength(0)
  })

  it('이 기기에 구독이 없으면 서비스 워커를 등록하지 않고 끝난다', async () => {
    stubBrowser('granted')
    await unregisterPush()
    expect(swRegister).not.toHaveBeenCalled()
    expect(requests).toHaveLength(0)
  })

  it('권한이 default면 요청·서버 호출 없이 끝난다', async () => {
    stubBrowser('default')
    getSubscription.mockResolvedValue({})
    await unregisterPush()
    expect(requests).toHaveLength(0)
    expect(requestPermission).not.toHaveBeenCalled()
  })
})

// 서버 삭제가 실패해도 이 기기로 알림이 오지 않게 Firebase 등록도 함께 해지한다
describe('unregisterPush의 Firebase 해지', () => {
  const paths = () => requests.map((q) => q.method)

  it('서버 삭제가 멈춰 있어도 해지한다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    holdDelete = new Promise(() => {})
    void unregisterPush()
    await vi.waitFor(() => expect(sdkUnregisterMock).toHaveBeenCalledTimes(1))
  })

  it('서버 삭제가 실패해도 해지한다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    failDelete = true
    await unregisterPush()
    expect(sdkUnregisterMock).toHaveBeenCalledTimes(1)
  })

  it('해지가 실패해도 서버에서 지우고 정상으로 끝난다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    sdkUnregisterMock.mockRejectedValue(new Error('messaging/fid-unregister-failed'))
    await expect(unregisterPush()).resolves.toBeUndefined()
    expect(sdkUnregisterMock).toHaveBeenCalledTimes(1)
    expect(paths()).toEqual(['POST', 'DELETE'])
  })

  it('해지가 멈춰 있어도 서버에서 지우고, 늦은 등록 요청 뒤에도 한 번 더 지운다', async () => {
    stubBrowser('granted')
    let release = () => {}
    holdPost = new Promise((resolve) => { release = resolve })
    void ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    sdkUnregisterMock.mockReturnValue(new Promise(() => {}))
    void unregisterPush()
    await vi.waitFor(() => expect(paths()).toEqual(['POST', 'DELETE']))
    release()
    await vi.waitFor(() => expect(paths()).toEqual(['POST', 'DELETE', 'DELETE']))
  })

  // SDK는 7일 안의 등록 기록이 있으면 재등록을 건너뛴다. 해지 응답을 받기 전에 페이지가 이동하면 SDK가 기록을 지우지 못한다
  it('해지 응답을 받지 못해도 SDK의 등록 기록은 지워져 다음 등록이 건너뛰지 않는다', async () => {
    stubBrowser('granted')
    stubSdkStore()
    await ensurePushRegistered({ prompt: false })
    sdkFidRecord = true
    let recordAtRequest: boolean | undefined
    sdkUnregisterMock.mockImplementation(() => { recordAtRequest = sdkFidRecord; return new Promise(() => {}) })
    void unregisterPush()
    await vi.waitFor(() => expect(sdkUnregisterMock).toHaveBeenCalledTimes(1))
    expect(recordAtRequest).toBe(false)
  })

  it('새로고침한 뒤에도 Firebase 등록을 한 기기면 해지한다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    getSubscription.mockResolvedValue({})
    await reloadPage()
    await unregisterPush()
    expect(sdkUnregisterMock).toHaveBeenCalledTimes(1)
  })

  it('Firebase 등록을 한 적 없는 기기는 해지하지 않는다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValue({})
    await unregisterPush()
    expect(paths()).toEqual([])
    expect(sdkUnregisterMock).not.toHaveBeenCalled()
  })

  it('401 자동 로그아웃은 등록을 유지한다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    requests.length = 0
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('location', { href: '', origin: 'http://localhost:3000' })
    void logout()
    await vi.waitFor(() => expect(window.location.href).toBe('/dashboard'))
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/auth/logout'])
    expect(sdkUnregisterMock).not.toHaveBeenCalled()
  })

  it('끄자마자 다시 켜면 해지가 끝난 뒤 등록한다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    let finish = () => {}
    sdkUnregisterMock.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
    const unregistered = unregisterPush()
    const again = ensurePushRegistered({ prompt: true })
    await vi.waitFor(() => expect(sdkUnregisterMock).toHaveBeenCalledTimes(1))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(sdkRegisterMock).toHaveBeenCalledTimes(1)
    finish()
    await unregistered
    expect(await again).toBe('registered')
    expect(sdkRegisterMock).toHaveBeenCalledTimes(2)
  })

  it('SDK 등록 중에 끄면 늦게 끝난 등록을 다시 해지하고, 그 뒤에 다시 켠다', async () => {
    stubBrowser('granted')
    const order: string[] = []
    let finish = () => {}
    sdkRegisterMock.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = () => { order.push('register'); onFid?.('fid-1'); resolve() } }))
      .mockImplementation(async () => { order.push('register'); onFid?.('fid-1') })
    sdkUnregisterMock.mockImplementation(async () => { order.push('unregister') })
    const first = ensurePushRegistered({ prompt: false })
    await vi.waitFor(() => expect(sdkRegisterMock).toHaveBeenCalledTimes(1))
    await unregisterPush() // 늦은 등록을 기다리지 않는다
    const again = ensurePushRegistered({ prompt: true })
    await new Promise((resolve) => setTimeout(resolve, 20))
    finish()
    expect(await first).toBe('token-failed')
    expect(await again).toBe('registered')
    expect(order).toEqual(['register', 'unregister', 'register'])
  })

  it('껐다 켜고 다시 꺼도 앞선 끄기의 늦은 해지가 마지막 등록을 지우지 않는다', async () => {
    stubBrowser('granted')
    await ensurePushRegistered({ prompt: false })
    const order: string[] = []
    let finish = () => {}
    sdkRegisterMock.mockImplementation(async () => { order.push('register'); onFid?.('fid-1') })
    sdkUnregisterMock
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finish = () => { order.push('unregister'); resolve() } }))
      .mockImplementation(async () => { order.push('unregister') })
    void unregisterPush()
    void ensurePushRegistered({ prompt: true })
    await vi.waitFor(() => expect(sdkUnregisterMock).toHaveBeenCalledTimes(1))
    await unregisterPush()
    const last = ensurePushRegistered({ prompt: true })
    await new Promise((resolve) => setTimeout(resolve, 20))
    finish()
    expect(await last).toBe('registered')
    expect(order.at(-1)).toBe('register')
    expect(order.filter((o) => o === 'register')).toHaveLength(1)
  })
})

describe('미지원 안내 문구', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'
  it.each([
    [IPHONE, 0, false, '홈 화면에 추가'],
    [MAC, 5, false, '홈 화면에 추가'], // iPadOS는 Mac UA + 터치
    [IPHONE, 0, true, 'iOS 16.4 이상'],
    [MAC, 0, false, '최신 Chrome'],
  ])('%s (터치 %i, standalone %s) → "%s"', (ua, touchPoints, standalone, expected) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: touchPoints })
    vi.stubGlobal('matchMedia', () => ({ matches: standalone }))
    expect(pushFailureMessage('unsupported')).toContain(expected)
  })
})
