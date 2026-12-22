import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { TradingAlertToggle } from './TradingAlertToggle'

function setup(notificationPrefs: Record<string, boolean>) {
  return mockApi({
    'GET /api/auth/me': { notificationPrefs } as never,
    'PATCH /api/settings/notifications/{type}': undefined as never,
  })
}

describe('TradingAlertToggle', () => {
  it('toggles the preference and sends the PATCH when a channel is set', async () => {
    const { requests } = setup({ ORDER_FILLED: false })
    const user = userEvent.setup()
    renderApp(<TradingAlertToggle type="ORDER_FILLED" label="매매 알림" channel="TELEGRAM" />)

    await waitFor(() => expect(requests).toHaveLength(1))
    await user.click(screen.getByRole('switch', { name: '매매 알림' }))

    await waitFor(() => expect(requests.some((r) => r.method === 'PATCH')).toBe(true))
    expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: '/api/settings/notifications/ORDER_FILLED', body: { enabled: true } })
  })

  it('알림 수단이 꺼져 있으면 꺼진 채로 잠근다', async () => {
    const { requests } = setup({ ORDER_FILLED: true })
    const user = userEvent.setup()
    renderApp(<TradingAlertToggle type="ORDER_FILLED" label="매매 알림" channel="NONE" />)

    const toggle = screen.getByRole('switch', { name: '매매 알림' })
    expect(toggle).toHaveAttribute('aria-disabled', 'true')
    expect(toggle).not.toBeChecked()
    await user.click(toggle)

    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
  })
})
