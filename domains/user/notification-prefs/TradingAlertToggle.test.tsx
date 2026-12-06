import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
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

  it('blocks the toggle and prompts to pick a channel when notifications are off', async () => {
    const { requests } = setup({ ORDER_FILLED: true })
    const user = userEvent.setup()
    renderApp(<TradingAlertToggle type="ORDER_FILLED" label="매매 알림" channel="NONE" />)

    expect(screen.getByText('알림 수단을 먼저 선택하세요')).toBeInTheDocument()

    await user.click(screen.getByRole('switch', { name: '매매 알림' }))

    expect(toast.info).toHaveBeenCalledWith('알림 수단을 먼저 선택하세요')
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
  })
})
