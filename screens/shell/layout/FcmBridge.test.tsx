import { useEffect } from 'react'
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import type { User } from '@domains/user/model/types'
import { renderApp } from '@testing/renderApp'
import { FcmBridge } from './FcmBridge'

vi.mock('@domains/user/fcm/providers/FcmAutoRegister', () => ({
  FcmAutoRegister: ({ onRegistered }: { onRegistered?: () => void }) => {
    useEffect(() => onRegistered?.(), [onRegistered])
    return <div data-testid="fcm-auto-register" />
  },
}))
vi.mock('@domains/user/fcm/providers/FcmForegroundListener', () => ({ FcmForegroundListener: () => <div data-testid="fcm-foreground-listener" /> }))

function renderWithMe(me: Pick<User, 'notificationChannel' | 'pushEnabled'>) {
  const queryClient = createQueryClient()
  queryClient.setQueryData($api.queryOptions('get', '/api/auth/me').queryKey, {
    id: 'u1', nickname: 'n', status: 'ACTIVE', hasTelegram: false, role: 'ADMIN', ...me,
  } as User)
  const adminKey = $api.queryOptions('get', '/api/admin/notification-settings').queryKey
  queryClient.setQueryData(adminKey, {} as never)
  renderApp(<FcmBridge />, { queryClient })
  return { queryClient, adminKey }
}

describe('FcmBridge', () => {
  it('개인 수단이 텔레그램이어도 pushEnabled면 등록과 수신을 마운트한다', async () => {
    renderWithMe({ notificationChannel: 'TELEGRAM', pushEnabled: true })
    expect(await screen.findByTestId('fcm-auto-register')).toBeInTheDocument()
    expect(await screen.findByTestId('fcm-foreground-listener')).toBeInTheDocument()
  })

  it('pushEnabled가 false면 아무것도 렌더링하지 않는다', async () => {
    const { queryClient, adminKey } = renderWithMe({ notificationChannel: 'FCM', pushEnabled: false })
    // 코드를 늦게 받으므로 한 박자 기다린 뒤에도 없어야 한다
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByTestId('fcm-auto-register')).not.toBeInTheDocument()
    expect(queryClient.getQueryState(adminKey)?.isInvalidated).toBe(false)
  })

  it('기기를 등록하면 받을 수 있는 관리자가 달라지므로 관리자 알림 설정을 무효화한다', async () => {
    const { queryClient, adminKey } = renderWithMe({ notificationChannel: 'NONE', pushEnabled: true })
    await waitFor(() => expect(queryClient.getQueryState(adminKey)?.isInvalidated).toBe(true))
  })
})
