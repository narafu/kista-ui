import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logout } from '@shared/lib/auth/browserSession'
import { LogoutButton } from './LogoutButton'

const { unregisterPushMock } = vi.hoisted(() => ({ unregisterPushMock: vi.fn() }))
vi.mock('@domains/user/fcm/api', () => ({ unregisterPush: unregisterPushMock }))

describe('LogoutButton', () => {
  beforeEach(() => {
    unregisterPushMock.mockReset().mockResolvedValue(undefined)
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')))
    Object.defineProperty(window, 'location', { value: { href: '', origin: 'http://localhost:3000' }, writable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('직접 로그아웃하면 KISTA 세션을 끝낸 뒤 카카오계정 로그아웃을 거쳐 대시보드로 돌아온다', async () => {
    render(<LogoutButton />)
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

    await vi.waitFor(() => expect(window.location.href).not.toBe(''))
    expect(fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    const url = new URL(window.location.href)
    expect(url.origin + url.pathname).toBe('https://kauth.kakao.com/oauth/logout')
    expect(url.searchParams.get('client_id')).toBe('test-client-id')
    expect(url.searchParams.get('logout_redirect_uri')).toBe('http://localhost:3000/dashboard')
  })

  it('세션이 끝나기 전에 이 기기의 푸시 토큰을 지운다 — 다음 사람이 매매 알림을 받지 않게', async () => {
    let finish = () => {}
    unregisterPushMock.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
    render(<LogoutButton />)
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

    await vi.waitFor(() => expect(unregisterPushMock).toHaveBeenCalled())
    expect(fetch).not.toHaveBeenCalled()
    finish()
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' }))
  })

  it('토큰 삭제 중 세션 만료로 자동 로그아웃이 먼저 일어나도 카카오계정까지 로그아웃한다', async () => {
    unregisterPushMock.mockImplementation(() => logout('session_expired')) // fetchWithSession이 갱신 거절에 부르는 것과 같다(되돌아오지 않는다)
    render(<LogoutButton />)
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))

    await vi.waitFor(() => expect(window.location.href).not.toBe(''))
    expect(window.location.href).toContain('https://kauth.kakao.com/oauth/logout')
    // 등록한 리다이렉트 주소 그대로여야 카카오가 받아 준다 — 만료 이유를 붙이지 않는다
    expect(new URL(window.location.href).searchParams.get('logout_redirect_uri')).toBe('http://localhost:3000/dashboard')
  })

  it('푸시 토큰 삭제가 멈춰도 3초 뒤에는 로그아웃한다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    unregisterPushMock.mockReturnValue(new Promise(() => {}))
    render(<LogoutButton />)
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))

    await vi.waitFor(() => expect(unregisterPushMock).toHaveBeenCalled())
    await vi.advanceTimersByTimeAsync(3000)
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' }))
  })
})
