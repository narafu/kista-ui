import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { NotificationSettings } from './NotificationSettings'

const { refreshMock, ensurePushRegisteredMock, unregisterPushMock, toastMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  ensurePushRegisteredMock: vi.fn(),
  unregisterPushMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: refreshMock }),
}))

vi.mock('sonner', () => ({
  toast: toastMock,
}))

vi.mock('@domains/user/fcm/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@domains/user/fcm/api')>()),
  ensurePushRegistered: ensurePushRegisteredMock,
  unregisterPush: unregisterPushMock,
}))

const patchHandlers = () => ({ 'PATCH /api/settings/notification-channel': undefined as never })

describe('NotificationSettings — FCM 해제', () => {
  beforeEach(() => {
    refreshMock.mockClear()
    ensurePushRegisteredMock.mockReset()
    unregisterPushMock.mockReset().mockResolvedValue(undefined)
    toastMock.success.mockClear()
    toastMock.error.mockClear()
    toastMock.dismiss.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('현재 알림 수단을 선택 상태로 표시한다', () => {
    mockApi(patchHandlers())
    renderApp(<NotificationSettings currentChannel="FCM" hasTelegram={false} />)

    expect(screen.getByRole('button', { name: /푸시 알림/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('FCM에서 NONE으로 전환하면 채널 변경 뒤 서버 토큰을 해제한다', async () => {
    const order: string[] = []
    const { requests } = mockApi({
      'PATCH /api/settings/notification-channel': () => { order.push('patch'); return undefined as never },
      'GET /api/auth/me': { pushEnabled: false } as never,
    })
    unregisterPushMock.mockImplementation(() => { order.push('unregister'); return Promise.resolve() })
    const user = userEvent.setup()
    renderApp(<NotificationSettings currentChannel="FCM" hasTelegram={false} />)

    await user.click(screen.getByRole('button', { name: /끄기/ }))

    await waitFor(() => expect(unregisterPushMock).toHaveBeenCalledTimes(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/settings/notification-channel', body: { channel: 'NONE' } })
    expect(order).toEqual(['patch', 'unregister'])
    expect(ensurePushRegisteredMock).not.toHaveBeenCalled()
    expect(refreshMock).not.toHaveBeenCalled()
  })

  it('ALL에서 TELEGRAM으로 전환하면 푸시가 빠지므로 서버 토큰을 해제한다', async () => {
    const { requests } = mockApi({ ...patchHandlers(), 'GET /api/auth/me': { pushEnabled: false } as never })
    const user = userEvent.setup()
    renderApp(<NotificationSettings currentChannel="ALL" hasTelegram={true} />)

    // 버튼 접근성 이름은 label+desc 텍스트가 이어붙어 계산된다 — "모두" 버튼의 desc("텔레그램 + 푸시 동시 수신")도
    // "텔레그램"을 포함하므로 /텔레그램/만으로는 두 버튼과 모두 매칭된다. label이 "텔레그램"으로 시작하는 버튼만 선택하도록 앵커 처리.
    await user.click(screen.getByRole('button', { name: /^텔레그램/ }))

    await waitFor(() => expect(unregisterPushMock).toHaveBeenCalledTimes(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { channel: 'TELEGRAM' } })
    expect(refreshMock).not.toHaveBeenCalled()
  })

  it.each([
    ['관리자 푸시가 남아 있으면(pushEnabled)', { pushEnabled: true } as never],
    ['바꾼 뒤 내 정보를 다시 받지 못하면', apiError(503)],
  ])('개인 푸시를 꺼도 %s 기기를 해지하지 않는다', async (_label, me) => {
    const { requests } = mockApi({ ...patchHandlers(), 'GET /api/auth/me': me })
    renderApp(<NotificationSettings currentChannel="FCM" hasTelegram={false} />)

    await userEvent.click(screen.getByRole('button', { name: /끄기/ }))

    await waitFor(() => expect(requests.some((r) => r.path === '/api/auth/me')).toBe(true))
    await waitFor(() => expect(screen.queryByText('적용 중…')).not.toBeInTheDocument())
    await new Promise((resolve) => setTimeout(resolve, 20)) // 응답을 읽은 뒤의 판단까지 기다린다
    expect(unregisterPushMock).not.toHaveBeenCalled()
  })

  it('받아 둔 내 정보가 아직 푸시를 쓴다고 해도 바꾼 뒤의 값으로 판단해 해지한다', async () => {
    mockApi({ ...patchHandlers(), 'GET /api/auth/me': { pushEnabled: false } as never })
    const queryClient = createQueryClient()
    queryClient.setQueryData($api.queryOptions('get', '/api/auth/me').queryKey, { pushEnabled: true } as never)
    renderApp(<NotificationSettings currentChannel="FCM" hasTelegram={false} />, { queryClient })

    await userEvent.click(screen.getByRole('button', { name: /끄기/ }))

    await waitFor(() => expect(unregisterPushMock).toHaveBeenCalledTimes(1))
  })

  it('TELEGRAM에서 FCM으로 전환하면 등록 뒤 채널을 바꾸고 성공 토스트를 띄운다', async () => {
    const { requests } = mockApi(patchHandlers())
    ensurePushRegisteredMock.mockResolvedValue('registered')
    const user = userEvent.setup()
    renderApp(<NotificationSettings currentChannel="TELEGRAM" hasTelegram={true} />)

    await user.click(screen.getByRole('button', { name: /푸시 알림/ }))

    expect(ensurePushRegisteredMock).toHaveBeenCalledWith({ prompt: true })
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('푸시 알림을 등록했습니다'))
    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { channel: 'FCM' } })
    // 진입할 때 띄운 '이 기기에서 푸시 알림이 꺼져 있습니다' 안내가 남지 않게 거둔다
    expect(toastMock.dismiss).toHaveBeenCalledWith('fcm-auto-register')
    expect(unregisterPushMock).not.toHaveBeenCalled()
  })

  it('권한이 차단되면 토스트와 안내를 띄우고 채널을 바꾸지 않는다', async () => {
    const { requests } = mockApi(patchHandlers())
    ensurePushRegisteredMock.mockResolvedValue('denied')
    const user = userEvent.setup()
    renderApp(<NotificationSettings currentChannel="NONE" hasTelegram={false} />)

    await user.click(screen.getByRole('button', { name: /푸시 알림/ }))

    expect(toastMock.error).toHaveBeenCalledWith('알림이 차단되어 있습니다. 브라우저 설정 > 알림에서 허용 후 다시 시도해주세요.')
    expect(await screen.findByText(/이 사이트를 허용해주세요/)).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('서버 등록이 실패하면 토스트를 띄우고 채널을 바꾸지 않는다', async () => {
    const { requests } = mockApi(patchHandlers())
    ensurePushRegisteredMock.mockResolvedValue('register-failed')
    const user = userEvent.setup()
    renderApp(<NotificationSettings currentChannel="NONE" hasTelegram={false} />)

    await user.click(screen.getByRole('button', { name: /푸시 알림/ }))

    expect(toastMock.error).toHaveBeenCalledWith('푸시 알림 등록에 실패했습니다')
    expect(requests).toHaveLength(0)
  })
})

describe('NotificationSettings — 이 기기의 푸시 상태', () => {
  const stubPermission = (permission: NotificationPermission) => {
    vi.stubGlobal('Notification', { permission })
    vi.stubGlobal('PushManager', class {})
    vi.stubGlobal('navigator', { ...navigator, userAgent: 'test', serviceWorker: {} })
  }
  beforeEach(() => {
    ensurePushRegisteredMock.mockReset()
    toastMock.success.mockClear()
    toastMock.error.mockClear()
    toastMock.dismiss.mockClear()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('푸시 채널인데 이 기기가 아직 허용하지 않았으면 알리고, 버튼으로 이 기기만 등록한다(채널은 그대로)', async () => {
    const user = userEvent.setup()
    stubPermission('default')
    const { requests } = mockApi({})
    ensurePushRegisteredMock.mockImplementation(async () => { stubPermission('granted'); return 'registered' })
    renderApp(<NotificationSettings currentChannel="ALL" hasTelegram />)

    expect(screen.getByText('이 기기에서는 푸시 알림이 꺼져 있습니다.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '이 기기에서 켜기' }))

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('푸시 알림을 등록했습니다'))
    expect(ensurePushRegisteredMock).toHaveBeenCalledWith({ prompt: true })
    expect(requests).toHaveLength(0)
    expect(toastMock.dismiss).toHaveBeenCalledWith('fcm-auto-register')
    expect(screen.queryByText('이 기기에서는 푸시 알림이 꺼져 있습니다.')).not.toBeInTheDocument()
  })

  it('권한은 허용했지만 등록에 실패하면 안내와 버튼을 남겨 다시 시도하게 한다', async () => {
    const user = userEvent.setup()
    stubPermission('default')
    mockApi({})
    ensurePushRegisteredMock.mockImplementation(async () => { stubPermission('granted'); return 'register-failed' })
    renderApp(<NotificationSettings currentChannel="ALL" hasTelegram />)
    await user.click(screen.getByRole('button', { name: '이 기기에서 켜기' }))
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
    ensurePushRegisteredMock.mockResolvedValue('registered')
    await user.click(await screen.findByRole('button', { name: '이 기기에서 켜기' }))
    await waitFor(() => expect(screen.queryByText('이 기기에서는 푸시 알림이 꺼져 있습니다.')).not.toBeInTheDocument())
  })

  it('이 기기에서 차단했으면 푸시 채널을 고른 상태에서도 바로 알린다', () => {
    stubPermission('denied')
    mockApi({})
    renderApp(<NotificationSettings currentChannel="FCM" hasTelegram={false} />)
    expect(screen.getByText(/알림이 차단되어 있습니다/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '이 기기에서 켜기' })).not.toBeInTheDocument()
  })

  it.each([['granted', 'FCM'], ['default', 'TELEGRAM']] as const)('권한 %s, 채널 %s이면 기기 안내가 없다', (permission, channel) => {
    stubPermission(permission)
    mockApi({})
    renderApp(<NotificationSettings currentChannel={channel} hasTelegram />)
    expect(screen.queryByText(/이 기기에서는/)).not.toBeInTheDocument()
  })
})
