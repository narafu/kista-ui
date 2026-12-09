import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LogoutButton } from './LogoutButton'

describe('LogoutButton', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_KAKAO_CLIENT_ID', 'test-client-id')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')))
    Object.defineProperty(window, 'location', { value: { href: '', origin: 'http://localhost:3000' }, writable: true })
  })
  afterEach(() => {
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
})
