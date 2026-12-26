import { toast } from 'sonner'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Schema } from '@shared/lib/api-schema'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi, type ApiHandlers, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AdminNotificationSettings } from './AdminNotificationSettings'

const { ensurePushRegisteredMock, unregisterPushMock, devicePushStateMock } = vi.hoisted(() => ({
  ensurePushRegisteredMock: vi.fn(),
  unregisterPushMock: vi.fn(),
  devicePushStateMock: vi.fn(),
}))
vi.mock('@domains/user/fcm/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@domains/user/fcm/api')>()),
  ensurePushRegistered: ensurePushRegisteredMock,
  unregisterPush: unregisterPushMock,
  devicePushState: devicePushStateMock,
}))

type Settings = Schema<'AdminNotificationSettingsResponse'>
const BASE = '/api/admin/notification-settings'

// 서버처럼 변경을 기억하고 다음 GET에 돌려준다
function setup(overrides: Partial<Settings> = {}, handlers: ApiHandlers = {}) {
  let state: Settings = {
    channel: 'ALL', hasTelegram: true, telegramBotUsername: 'kista_admin_bot',
    types: { ERROR: true, SIGNUP: true, SYSTEM: false }, noReachableAdmin: false, ...overrides,
  }
  const change = (next: (req: ApiRequest) => Partial<Settings>) => ((req: ApiRequest) => { state = { ...state, ...next(req) } }) as never
  const { requests } = mockApi({
    'GET /api/admin/notification-settings': () => state,
    'PATCH /api/admin/notification-settings/channel': change((req) => ({ channel: (req.body as { channel: Settings['channel'] }).channel })),
    'PATCH /api/admin/notification-settings/types/{type}': change((req) => ({ types: { ...state.types, [req.params.type]: (req.body as { enabled: boolean }).enabled } })),
    'PUT /api/admin/notification-settings/telegram': change(() => ({ hasTelegram: true, telegramBotUsername: 'kista_admin_bot', channel: 'TELEGRAM' })),
    'DELETE /api/admin/notification-settings/telegram': change(() => ({ hasTelegram: false, telegramBotUsername: null, channel: 'FCM' })),
    ...handlers,
  })
  // 레이아웃의 FcmBridge가 받아 둔 내 정보 — 수단을 바꾼 뒤에는 이 값이 아니라 새로 받은 값으로 판단해야 한다
  const queryClient = createQueryClient()
  queryClient.setQueryData($api.queryOptions('get', '/api/auth/me').queryKey, { pushEnabled: true } as never)
  renderApp(<AdminNotificationSettings />, { queryClient })
  const writes = () => requests.filter((r) => r.method !== 'GET')
  return { requests, writes, set: (next: Partial<Settings>) => { state = { ...state, ...next } } }
}

const toggle = (name: string) => screen.findByRole('switch', { name })
const WARNING = '지금 관리자 알림을 받을 수 있는 관리자가 없습니다. 오류가 나도 알림이 가지 않습니다.'

describe('AdminNotificationSettings', () => {
  beforeEach(() => {
    ensurePushRegisteredMock.mockReset().mockResolvedValue('registered')
    unregisterPushMock.mockReset().mockResolvedValue(undefined)
    devicePushStateMock.mockReset().mockReturnValue('granted')
  })

  it('종류 이름은 meta로, 켜짐은 서버 값으로 그린다', async () => {
    setup()
    expect(await toggle('오류·경보')).toBeChecked()
    expect(await toggle('작업·안내')).not.toBeChecked()
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument()
  })

  it('받을 수 있는 관리자가 없으면 경고하고, 이 기기를 등록하면 다시 확인한다', async () => {
    devicePushStateMock.mockReturnValue('needs-prompt')
    const { set } = setup({ channel: 'FCM', noReachableAdmin: true })
    expect(await screen.findByRole('alert')).toHaveTextContent(WARNING)

    set({ noReachableAdmin: false })
    await userEvent.click(screen.getByRole('button', { name: '이 기기에서 켜기' }))

    await waitFor(() => expect(screen.queryByText(WARNING)).not.toBeInTheDocument())
  })

  it('가입 신청은 확인 없이 끈다', async () => {
    const { writes } = setup()
    await userEvent.click(await toggle('가입 신청'))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0]).toMatchObject({ method: 'PATCH', path: `${BASE}/types/SIGNUP`, body: { enabled: false } })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(async () => expect(await toggle('가입 신청')).not.toBeChecked())
  })

  it('오류·경보는 확인한 뒤 끈다', async () => {
    const { writes } = setup()
    await userEvent.click(await toggle('오류·경보'))
    const dialog = await screen.findByRole('alertdialog', { name: '오류·경보 알림을 끄시겠습니까?' })
    expect(writes()).toHaveLength(0)

    await userEvent.click(within(dialog).getByRole('button', { name: '끄기' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0]).toMatchObject({ path: `${BASE}/types/ERROR`, body: { enabled: false } })
  })

  it('종류 변경이 거절되면 스위치가 서버 값으로 돌아온다', async () => {
    const { writes } = setup({}, { 'PATCH /api/admin/notification-settings/types/{type}': apiError(500) })
    await userEvent.click(await toggle('가입 신청'))
    await waitFor(() => expect(writes()).toHaveLength(1))
    await waitFor(async () => {
      expect(await toggle('가입 신청')).toBeChecked()
      expect(await toggle('가입 신청')).toBeEnabled()
    })
  })

  it('수단이 끄기면 종류를 바꿀 수 없다', async () => {
    setup({ channel: 'NONE' })
    await toggle('오류·경보')
    for (const s of screen.getAllByRole('switch')) expect(s).toHaveAttribute('aria-disabled', 'true')
  })

  it.each([[false, 1], [true, 0]])('푸시를 빼면 관리자 수단만 바꾸고, pushEnabled가 %s면 기기 해지는 %i번이다', async (pushEnabled, times) => {
    const { requests, writes } = setup({}, { 'GET /api/auth/me': { pushEnabled } as never })
    await userEvent.click(await screen.findByRole('button', { name: /^텔레그램/ }))
    await waitFor(() => expect(requests.some((r) => r.path === '/api/auth/me')).toBe(true))
    await new Promise((resolve) => setTimeout(resolve, 20)) // 응답을 읽은 뒤의 판단까지 기다린다
    expect(writes()).toHaveLength(1)
    expect(writes()[0]).toMatchObject({ method: 'PATCH', path: `${BASE}/channel`, body: { channel: 'TELEGRAM' } })
    expect(unregisterPushMock).toHaveBeenCalledTimes(times)
  })

  it('봇을 연결하면 수단은 서버에 맡기고, 폼이 사라져도 연결을 알린다', async () => {
    const { writes } = setup({ channel: 'NONE', hasTelegram: false, telegramBotUsername: null })
    await userEvent.type(await screen.findByPlaceholderText('123456:ABC-DEF…'), '123456:ABC')
    await userEvent.type(screen.getByPlaceholderText('-100123456789'), '-100123456789')
    await userEvent.click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByText('@kista_admin_bot')).toBeInTheDocument()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('텔레그램을 연결했습니다'))
    expect(writes()).toHaveLength(1)
    expect(writes()[0]).toMatchObject({ method: 'PUT', path: `${BASE}/telegram`, body: { botToken: '123456:ABC', chatId: '-100123456789' } })
  })

  it('봇 해제는 확인을 거친다', async () => {
    const { writes } = setup()
    await userEvent.click(await screen.findByRole('button', { name: '연결 해제' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('해제하면 텔레그램으로 관리자 알림을 받을 수 없습니다.')).toBeInTheDocument()
    expect(writes()).toHaveLength(0)

    await userEvent.click(within(dialog).getByRole('button', { name: '연결 해제' }))
    expect(await screen.findByPlaceholderText('123456:ABC-DEF…')).toBeInTheDocument()
    expect(writes()).toEqual([expect.objectContaining({ method: 'DELETE', path: `${BASE}/telegram` })])
    expect(toast.success).toHaveBeenCalledWith('텔레그램 연결을 해제했습니다')
  })
})
