import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { NotificationSettings } from './NotificationSettings'

const { refreshMock, ensurePushRegisteredMock, unregisterPushMock, toastMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
  ensurePushRegisteredMock: vi.fn(),
  unregisterPushMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn() },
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
    const { requests } = mockApi({ 'PATCH /api/settings/notification-channel': () => { order.push('patch'); return undefined as never } })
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
    const { requests } = mockApi(patchHandlers())
    const user = userEvent.setup()
    renderApp(<NotificationSettings currentChannel="ALL" hasTelegram={true} />)

    // 버튼 접근성 이름은 label+desc 텍스트가 이어붙어 계산된다 — "모두" 버튼의 desc("텔레그램 + 푸시 동시 수신")도
    // "텔레그램"을 포함하므로 /텔레그램/만으로는 두 버튼과 모두 매칭된다. label이 "텔레그램"으로 시작하는 버튼만 선택하도록 앵커 처리.
    await user.click(screen.getByRole('button', { name: /^텔레그램/ }))

    await waitFor(() => expect(unregisterPushMock).toHaveBeenCalledTimes(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', body: { channel: 'TELEGRAM' } })
    expect(refreshMock).not.toHaveBeenCalled()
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
