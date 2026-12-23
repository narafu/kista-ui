import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { SettingsPageContent } from './SettingsPageContent'

vi.mock('@domains/user/delete-user-account/DeleteAccountButton', () => ({ DeleteAccountButton: () => null }))
vi.mock('@domains/user/telegram-connect/TelegramSection', () => ({ TelegramSection: () => null }))
vi.mock('@domains/user/notification-channel/NotificationSettings', () => ({ NotificationSettings: () => null }))
vi.mock('@domains/user/theme-select/ThemeCards', () => ({ ThemeCards: () => null }))
vi.mock('@domains/user/edit-nickname/NicknameEditor', () => ({ NicknameEditor: () => null }))

const me = { nickname: '테스터', status: 'ACTIVE', notificationChannel: 'TELEGRAM', notificationPrefs: {} } as never

describe('SettingsPageContent', () => {
  it('알림 스위치 6개가 meta 이름으로 순서대로 보인다', async () => {
    mockApi({ 'GET /api/auth/me': me })
    const types = ['TRADING_ALERT', 'CYCLE_ALERT', 'PROBLEM_ALERT', 'API_KEY_ALERT', 'MARKET_ALERT', 'FINANCE_REMINDER']
    // 화면에 이름을 직접 적으면 실패하도록 실제와 다른 라벨을 준다
    renderApp(<SettingsPageContent />, { meta: { notificationTypes: types.map((code) => ({ code, label: `meta ${code}` })) } })
    await screen.findByText('meta TRADING_ALERT')
    const names = within(document.getElementById('notifications')!)
      .getAllByRole('switch')
      .map((el) => el.getAttribute('aria-label'))
    expect(names).toEqual(types.map((code) => `meta ${code}`))
  })

  it.each([
    ['문제 알림', '문제 알림을 끄시겠습니까?', '매매가 멈춰도 모를 수 있습니다.'],
    ['API 키 만료', 'API 키 만료 알림을 끄시겠습니까?', '키가 만료되면 매매가 멈춥니다.'],
  ])('%s은 끌 때 확인 창을 띄운다', async (name, title, description) => {
    const { requests } = mockApi({ 'GET /api/auth/me': me })
    renderApp(<SettingsPageContent />)
    await userEvent.click(await screen.findByRole('switch', { name }))
    expect(await screen.findByRole('alertdialog', { name: title })).toHaveTextContent(description)
    expect(requests.some((r) => r.method === 'PATCH')).toBe(false)
  })

  it.each([
    ['매매 결산', 'TRADING_ALERT'],
    ['진행 상황', 'CYCLE_ALERT'],
    ['장 시작/마감', 'MARKET_ALERT'],
    ['가계부 등록', 'FINANCE_REMINDER'],
  ])('%s은 확인 없이 바로 꺼진다', async (name, type) => {
    const { requests } = mockApi({ 'GET /api/auth/me': me, 'PATCH /api/settings/notifications/{type}': undefined as never })
    renderApp(<SettingsPageContent />)
    await userEvent.click(await screen.findByRole('switch', { name }))
    await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: `/api/settings/notifications/${type}`, body: { enabled: false } }))
  })

  it('조회가 끝나기 전에는 기본값을 실제 설정처럼 보이지 않는다', async () => {
    mockApi({ 'GET /api/auth/me': { nickname: '테스터', status: 'ACTIVE', notificationPrefs: {} } as never })
    renderApp(<SettingsPageContent />)
    expect(screen.queryByText('매매 결산')).not.toBeInTheDocument()
    expect(await screen.findByText('매매 결산')).toBeInTheDocument()
  })
})
