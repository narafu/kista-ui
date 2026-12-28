import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { NotificationTypeToggle } from './NotificationTypeToggle'

function setup(notificationPrefs: Record<string, boolean>) {
  return mockApi({
    'GET /api/auth/me': { notificationPrefs } as never,
    'PATCH /api/settings/notifications/{type}': undefined as never,
  })
}

describe('NotificationTypeToggle', () => {
  it('toggles the preference and sends the PATCH when a channel is set', async () => {
    const { requests } = setup({ ORDER_FILLED: false })
    const user = userEvent.setup()
    renderApp(<NotificationTypeToggle type="ORDER_FILLED" label="매매 알림" channel="TELEGRAM" />)

    await waitFor(() => expect(requests).toHaveLength(1))
    await user.click(screen.getByRole('switch', { name: '매매 알림' }))

    await waitFor(() => expect(requests.some((r) => r.method === 'PATCH')).toBe(true))
    expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: '/api/settings/notifications/ORDER_FILLED', body: { enabled: true } })
  })

  it('알림 수단이 꺼져 있으면 꺼진 채로 잠근다', async () => {
    const { requests } = setup({ ORDER_FILLED: true })
    const user = userEvent.setup()
    renderApp(<NotificationTypeToggle type="ORDER_FILLED" label="매매 알림" channel="NONE" />)

    const toggle = screen.getByRole('switch', { name: '매매 알림' })
    expect(toggle).toHaveAttribute('aria-disabled', 'true')
    expect(toggle).not.toBeChecked()
    await user.click(toggle)

    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
  })

  describe('끌 때 확인이 필요한 유형', () => {
    const toggle = <NotificationTypeToggle type="PROBLEM_ALERT" label="문제 알림" channel="TELEGRAM" confirmOff={{ title: '끌까요?', description: '설명' }} />

    it('취소하면 요청 없이 켜진 채로 두고, 확인하면 끈다', async () => {
      const { requests } = setup({})
      const user = userEvent.setup()
      renderApp(toggle)
      await waitFor(() => expect(requests).toHaveLength(1))

      await user.click(screen.getByRole('switch', { name: '문제 알림' }))
      await user.click(await screen.findByRole('button', { name: '취소' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(screen.getByRole('switch', { name: '문제 알림' })).toBeChecked()
      expect(requests.some((r) => r.method === 'PATCH')).toBe(false)

      await user.click(screen.getByRole('switch', { name: '문제 알림' }))
      await user.click(await screen.findByRole('button', { name: '끄기' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(requests.filter((r) => r.method === 'PATCH')).toMatchObject([{ path: '/api/settings/notifications/PROBLEM_ALERT', body: { enabled: false } }])
    })

    it('켤 때는 묻지 않고 바로 보낸다', async () => {
      const { requests } = setup({ PROBLEM_ALERT: false })
      const user = userEvent.setup()
      renderApp(toggle)
      await waitFor(() => expect(screen.getByRole('switch', { name: '문제 알림' })).not.toBeChecked())

      await user.click(screen.getByRole('switch', { name: '문제 알림' }))

      await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ body: { enabled: true } }))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
  })
})
