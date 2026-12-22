import { screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { SettingsPageContent } from './SettingsPageContent'

vi.mock('@domains/user/delete-user-account/DeleteAccountButton', () => ({ DeleteAccountButton: () => null }))
vi.mock('@domains/user/telegram-connect/TelegramSection', () => ({ TelegramSection: () => null }))
vi.mock('@domains/user/notification-channel/NotificationSettings', () => ({ NotificationSettings: () => null }))
vi.mock('@domains/user/theme-select/ThemeCards', () => ({ ThemeCards: () => null }))
vi.mock('@domains/user/edit-nickname/NicknameEditor', () => ({ NicknameEditor: () => null }))
vi.mock('@domains/user/notification-prefs/TradingAlertToggle', () => ({
  TradingAlertToggle: ({ type }: { type: string }) => <span>toggle:{type}</span>,
}))

describe('SettingsPageContent', () => {
  it('가계부 등록 알림 토글이 장 시작/마감 알림 아래에 노출된다', async () => {
    mockApi({ 'GET /api/auth/me': { nickname: '테스터', status: 'ACTIVE', notificationPrefs: {} } as never })
    renderApp(<SettingsPageContent />)
    expect(await screen.findByText('가계부 등록 알림')).toBeInTheDocument()
    expect(screen.getByText('toggle:FINANCE_REMINDER')).toBeInTheDocument()
  })

  it('조회가 끝나기 전에는 기본값을 실제 설정처럼 보이지 않는다', async () => {
    mockApi({ 'GET /api/auth/me': { nickname: '테스터', status: 'ACTIVE', notificationPrefs: {} } as never })
    renderApp(<SettingsPageContent />)
    expect(screen.queryByText('매매 알림')).not.toBeInTheDocument()
    expect(await screen.findByText('매매 알림')).toBeInTheDocument()
  })
})
