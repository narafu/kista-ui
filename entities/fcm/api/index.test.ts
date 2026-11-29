import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { ensurePushRegistered, hasPushPermission } from './index'

const { clientFetchMock, getTokenMock, getFirebaseMessagingMock } = vi.hoisted(() => ({
  clientFetchMock: vi.fn(),
  getTokenMock: vi.fn(),
  getFirebaseMessagingMock: vi.fn(),
}))

vi.mock('@shared/lib/api-client', () => ({
  clientFetch: clientFetchMock,
  jsonBody: (method: string, body: unknown) => ({ method, body: JSON.stringify(body) }),
}))
vi.mock('firebase/messaging', () => ({ getToken: getTokenMock }))
vi.mock('@shared/lib/firebase', () => ({ getFirebaseMessaging: getFirebaseMessagingMock }))

const requestPermission = vi.fn()
const register = vi.fn()
const getSubscription = vi.fn()
const getRegistration = vi.fn()

function stubBrowser(permission: string) {
  vi.stubGlobal('Notification', { permission, requestPermission })
  vi.stubGlobal('PushManager', {})
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register, getRegistration } })
}

describe('푸시 등록', () => {
  beforeEach(() => {
    clientFetchMock.mockReset().mockResolvedValue(undefined)
    getTokenMock.mockReset().mockResolvedValue('tok')
    getFirebaseMessagingMock.mockReset().mockReturnValue({})
    requestPermission.mockReset().mockResolvedValue('granted')
    register.mockReset().mockResolvedValue({})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('prompt=true면 첫 await 전에 requestPermission이 이미 호출된다(iOS 사용자 제스처 보존)', () => {
    stubBrowser('default')
    void ensurePushRegistered({ prompt: true })
    expect(requestPermission).toHaveBeenCalledTimes(1)
  })

  it('prompt=false이고 권한이 default면 권한 요청·서버 호출 없이 denied', async () => {
    stubBrowser('default')
    expect(await ensurePushRegistered({ prompt: false })).toBe('denied')
    expect(requestPermission).not.toHaveBeenCalled()
    expect(register).not.toHaveBeenCalled()
    expect(clientFetchMock).not.toHaveBeenCalled()
  })

  it('권한 팝업을 그냥 닫으면(default) 차단이 아니라 token-failed', async () => {
    stubBrowser('default')
    requestPermission.mockResolvedValue('default')
    expect(await ensurePushRegistered({ prompt: true })).toBe('token-failed')
    expect(clientFetchMock).not.toHaveBeenCalled()
  })

  it('서비스 워커 등록이 실패하면 처리되지 않은 rejection 없이 token-failed', async () => {
    stubBrowser('granted')
    register.mockRejectedValue(new Error('404'))
    expect(await ensurePushRegistered({ prompt: false })).toBe('token-failed')
    expect(getTokenMock).not.toHaveBeenCalled()
  })

  it('prompt=true에서 권한이 거부되면 denied', async () => {
    stubBrowser('default')
    requestPermission.mockResolvedValue('denied')
    expect(await ensurePushRegistered({ prompt: true })).toBe('denied')
    expect(clientFetchMock).not.toHaveBeenCalled()
  })

  it('브라우저가 지원하지 않으면 unsupported', async () => {
    vi.stubGlobal('Notification', undefined)
    vi.stubGlobal('PushManager', undefined)
    delete (window as { Notification?: unknown }).Notification
    delete (window as { PushManager?: unknown }).PushManager
    expect(await ensurePushRegistered({ prompt: true })).toBe('unsupported')
  })

  it('성공하면 토큰을 서버에 POST하고 registered', async () => {
    stubBrowser('granted')
    expect(await ensurePushRegistered({ prompt: false })).toBe('registered')
    expect(clientFetchMock).toHaveBeenCalledWith('/api/fcm/tokens', {
      method: 'POST',
      body: JSON.stringify({ token: 'tok', platform: 'WEB' }),
    })
  })

  it('토큰 발급이 실패하면 token-failed', async () => {
    stubBrowser('granted')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    getTokenMock.mockRejectedValue(new Error('boom'))
    expect(await ensurePushRegistered({ prompt: false })).toBe('token-failed')
  })

  it('서버 등록이 실패하면 register-failed', async () => {
    stubBrowser('granted')
    clientFetchMock.mockRejectedValue(new Error('500'))
    expect(await ensurePushRegistered({ prompt: false })).toBe('register-failed')
  })

  it('hasPushPermission은 granted일 때만 true', () => {
    stubBrowser('granted')
    expect(hasPushPermission()).toBe(true)
    stubBrowser('default')
    expect(hasPushPermission()).toBe(false)
  })
})

describe('unregisterPush', () => {
  let unregisterPush: () => Promise<void>

  beforeEach(async () => {
    // 모듈 변수 캐시 토큰을 비우려고 모듈을 새로 읽는다
    vi.resetModules()
    ;({ unregisterPush } = await import('./index'))
    clientFetchMock.mockReset().mockResolvedValue(undefined)
    getTokenMock.mockReset().mockResolvedValue('token/with special+chars')
    getFirebaseMessagingMock.mockReset().mockReturnValue({})
    requestPermission.mockReset()
    register.mockReset().mockResolvedValue({})
    getSubscription.mockReset().mockResolvedValue({})
    getRegistration.mockReset().mockResolvedValue({ pushManager: { getSubscription } })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('권한이 granted면 URL 인코딩된 토큰 경로로 DELETE를 보낸다', async () => {
    stubBrowser('granted')
    await unregisterPush()
    expect(clientFetchMock).toHaveBeenCalledWith(
      '/api/fcm/tokens/token%2Fwith%20special%2Bchars',
      { method: 'DELETE' },
    )
  })

  it('이 기기에 구독이 없으면 새 토큰을 만들지 않고 끝난다', async () => {
    stubBrowser('granted')
    getSubscription.mockResolvedValue(null)
    await unregisterPush()
    expect(getTokenMock).not.toHaveBeenCalled()
    expect(register).not.toHaveBeenCalled()
    expect(clientFetchMock).not.toHaveBeenCalled()
  })

  it('권한이 default면 요청·서버 호출 없이 끝난다', async () => {
    stubBrowser('default')
    await unregisterPush()
    expect(clientFetchMock).not.toHaveBeenCalled()
    expect(requestPermission).not.toHaveBeenCalled()
  })
})
