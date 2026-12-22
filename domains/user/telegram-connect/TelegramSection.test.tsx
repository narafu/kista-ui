import { toast } from 'sonner'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { NotificationChannel } from '@domains/user/model/types'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { PendingTelegramConnect } from './PendingTelegramConnect'
import { TelegramSection } from './TelegramSection'

const handlers = () => ({
  'PUT /api/settings/telegram': undefined as never,
  'PATCH /api/settings/notification-channel': undefined as never,
})

async function fillAndSubmit(button: string) {
  await userEvent.type(screen.getByPlaceholderText('123456:ABC-DEF…'), ' 123456:ABC ')
  await userEvent.type(screen.getByPlaceholderText('-100123456789'), ' -100123456789 ')
  await userEvent.click(screen.getByRole('button', { name: button }))
}

describe('TelegramSection', () => {
  it('blocks submission and shows field errors when bot token and chat id are empty', async () => {
    const { requests } = mockApi(handlers())
    renderApp(<TelegramSection hasTelegram={false} telegramBotUsername={null} currentChannel="NONE" />)

    await userEvent.click(screen.getByRole('button', { name: '연결하기' }))

    expect(await screen.findByText('Bot Token을 입력하세요')).toBeInTheDocument()
    expect(screen.getByText('Chat ID를 입력하세요')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('봇 토큰은 가린 채 입력하고 보기 버튼으로만 드러낸다', async () => {
    renderApp(<TelegramSection hasTelegram={false} telegramBotUsername={null} currentChannel="NONE" />)
    const input = screen.getByLabelText(/^Bot Token/, { selector: 'input' })
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'Bot Token 보기' }))
    expect(input).toHaveAttribute('type', 'text')
  })

  it('PUTs the trimmed bot token and chat id when connecting', async () => {
    const { requests } = mockApi(handlers())
    renderApp(<TelegramSection hasTelegram={false} telegramBotUsername={null} currentChannel="TELEGRAM" />)

    await fillAndSubmit('연결하기')

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PUT', path: '/api/settings/telegram', body: { botToken: '123456:ABC', chatId: '-100123456789' } })
    // 입력은 연결 뒤 비운다
    await waitFor(() => expect(screen.getByPlaceholderText('123456:ABC-DEF…')).toHaveValue(''))
  })

  it.each<[NotificationChannel, string | null]>([['NONE', 'TELEGRAM'], ['FCM', 'ALL'], ['TELEGRAM', null], ['ALL', null]])(
    '연결 성공 뒤 알림 수단이 %s이면 %s로 바꾼다',
    async (current, next) => {
      const { requests } = mockApi(handlers())
      renderApp(<TelegramSection hasTelegram={false} telegramBotUsername={null} currentChannel={current} />)

      await fillAndSubmit('연결하기')

      await waitFor(() => expect(requests.some((r) => r.method === 'PUT')).toBe(true))
      const patch = requests.find((r) => r.method === 'PATCH')
      if (next) await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')?.body).toEqual({ channel: next }))
      else expect(patch).toBeUndefined()
    },
  )

  it('disconnects the linked chat only after confirming', async () => {
    const { requests } = mockApi({ 'DELETE /api/settings/telegram': undefined as never })
    renderApp(<TelegramSection hasTelegram telegramBotUsername="kista_bot" currentChannel="TELEGRAM" />)

    await userEvent.click(screen.getByRole('button', { name: '연결 해제' }))
    expect(requests).toHaveLength(0)

    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '연결 해제' }))
    await waitFor(() => expect(requests).toHaveLength(1))
  })
})

describe('PendingTelegramConnect', () => {
  // 서버 상태를 흉내 낸다 — 연결·해제에 따라 /me의 hasTelegram이 바뀐다
  function setup(connected = false) {
    let hasTelegram = connected
    return mockApi({
      'GET /api/auth/me': () => ({ hasTelegram, notificationChannel: 'NONE' }) as never,
      'PUT /api/settings/telegram': (() => { hasTelegram = true }) as never,
      'DELETE /api/settings/telegram': (() => { hasTelegram = false }) as never,
      'PATCH /api/settings/notification-channel': undefined as never,
    })
  }

  it('연결하면 새로고침 없이 연결됨으로 바뀌고 알림 수단에 텔레그램을 더한다', async () => {
    const { requests } = setup()
    renderApp(<PendingTelegramConnect />)

    await userEvent.click(await screen.findByRole('button', { name: '텔레그램 봇 연결하기' }))
    await fillAndSubmit('연결하기')

    expect(await screen.findByText(/텔레그램 봇이 연결되었습니다/)).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith('텔레그램을 연결했습니다')
    expect(requests.find((r) => r.method === 'PUT')).toMatchObject({ path: '/api/settings/telegram', body: { botToken: '123456:ABC', chatId: '-100123456789' } })
    await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')?.body).toEqual({ channel: 'TELEGRAM' }))
  })

  it('해제하면 연결 버튼으로 돌아가고 알린다', async () => {
    setup(true)
    renderApp(<PendingTelegramConnect />)

    await userEvent.click(await screen.findByRole('button', { name: '연결 해제' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '연결 해제' }))

    expect(await screen.findByRole('button', { name: '텔레그램 봇 연결하기' })).toBeInTheDocument()
    expect(toast.success).toHaveBeenCalledWith('텔레그램 연결을 해제했습니다')
  })

  it('빈 값은 요청 없이 오류를 보이고, 취소하면 입력을 비우고 닫는다', async () => {
    const { requests } = setup()
    renderApp(<PendingTelegramConnect />)

    await userEvent.click(await screen.findByRole('button', { name: '텔레그램 봇 연결하기' }))
    await userEvent.click(screen.getByRole('button', { name: '연결하기' }))
    expect(await screen.findByText('Bot Token을 입력하세요')).toBeInTheDocument()
    expect(requests.some((r) => r.method === 'PUT')).toBe(false)

    await userEvent.type(screen.getByPlaceholderText('123456:ABC-DEF…'), 'x')
    await userEvent.click(screen.getByRole('button', { name: '취소' }))
    await userEvent.click(screen.getByRole('button', { name: '텔레그램 봇 연결하기' }))
    expect(screen.getByPlaceholderText('123456:ABC-DEF…')).toHaveValue('')
  })
})
