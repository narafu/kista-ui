import { act, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { $api } from '@shared/api/client'
import { FcmBridge } from './FcmBridge'

// 코드 받기 실패를 흉내 낸다 — 실제로는 import()가 거절된다
const chunk = vi.hoisted(() => ({ failing: false, attempts: 0 }))
vi.mock('@domains/user/fcm/providers/FcmAutoRegister', () => ({
  get FcmAutoRegister() {
    chunk.attempts++
    if (chunk.failing) throw new Error('Failed to load chunk')
    return () => <div data-testid="fcm-auto-register" />
  },
}))
vi.mock('@domains/user/fcm/providers/FcmForegroundListener', () => ({ FcmForegroundListener: () => <div data-testid="fcm-foreground-listener" /> }))

function clientWithChannel(notificationChannel: string) {
  const client = new QueryClient()
  client.setQueryData($api.queryOptions('get', '/api/auth/me').queryKey, {
    id: 'u1', nickname: 'n', status: 'ACTIVE', hasTelegram: false,
    role: 'USER', notificationChannel,
  })
  return client
}

const bridge = (client: QueryClient) => (
  <QueryClientProvider client={client}>
    <FcmBridge />
  </QueryClientProvider>
)

const renderWithChannel = (notificationChannel: string) => render(bridge(clientWithChannel(notificationChannel)))

describe('FcmBridge', () => {
  beforeEach(() => { chunk.failing = false; chunk.attempts = 0; window.history.replaceState(null, '', '/dashboard') })

  it('FCM 채널이면 FCM provider들을 마운트한다', async () => {
    renderWithChannel('FCM')
    expect(await screen.findByTestId('fcm-auto-register')).toBeInTheDocument()
    expect(await screen.findByTestId('fcm-foreground-listener')).toBeInTheDocument()
  })

  it('TELEGRAM 채널이면 아무것도 렌더링하지 않는다', () => {
    renderWithChannel('TELEGRAM')
    expect(screen.queryByTestId('fcm-auto-register')).not.toBeInTheDocument()
  })

  it.each([
    ['연결이 돌아오면', () => fireEvent(window, new Event('online'))],
    ['화면을 옮기면', (rerender: () => void) => { window.history.replaceState(null, '', '/settings'); rerender() }],
  ])('코드를 받지 못했어도 %s 다시 받는다', async (_, recover) => {
    chunk.failing = true
    const client = clientWithChannel('FCM')
    const { rerender } = render(bridge(client))
    await vi.waitFor(() => expect(chunk.attempts).toBeGreaterThan(0))
    await act(async () => {})
    expect(screen.queryByTestId('fcm-auto-register')).not.toBeInTheDocument()

    chunk.failing = false
    recover(() => rerender(bridge(client)))
    expect(await screen.findByTestId('fcm-auto-register')).toBeInTheDocument()
  })

  // 설정 화면은 서버가 me를 미리 받는다 — 레이아웃은 me 없이 그려졌는데 브라우저는 me가 있는 캐시로 hydrate한다
  it('서버가 me 없이 그린 화면에 me가 있는 캐시로 hydrate해도 어긋나지 않는다', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    container.innerHTML = renderToString(bridge(new QueryClient()))
    const onRecoverableError = vi.fn()

    render(bridge(clientWithChannel('FCM')), { container, hydrate: true, onRecoverableError })

    expect(await screen.findByTestId('fcm-auto-register')).toBeInTheDocument()
    expect(onRecoverableError).not.toHaveBeenCalled()
  })
})
