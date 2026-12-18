import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import { getAuthToken } from '@shared/lib/auth/token'
import AdminLayout from './layout'

const { notFoundMock } = vi.hoisted(() => ({
  notFoundMock: vi.fn(() => { throw new Error('NEXT_NOT_FOUND') }),
}))
vi.mock('next/navigation', () => ({ notFound: notFoundMock }))

const jwt = (payload: object) => `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`

vi.mock('@screens/shell/layout/AdminSidebar', () => ({
  AdminSidebar: () => <aside data-testid='admin-sidebar' />,
}))

vi.mock('@screens/shell/layout/AdminTopBar', () => ({
  AdminTopBar: () => <header data-testid='admin-top-bar' />,
}))

vi.mock('@shared/ui/pull-to-refresh/PullToRefresh', () => ({
  PullToRefresh: () => <div data-testid='pull-to-refresh' />,
}))

vi.mock('@shared/lib/auth/token', () => ({
  getAuthToken: vi.fn(),
}))

describe('AdminLayout', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    notFoundMock.mockClear()
  })

  it('renders pull-to-refresh for admin pages', async () => {
    // AdminLayout은 async Server Component라 RTL의 render()가 직접 다루지 못한다 —
    // 컴포넌트 호출을 먼저 await해 반환된 엘리먼트를 render()에 넘긴다.
    vi.mocked(getAuthToken).mockResolvedValue(jwt({ role: 'ADMIN', status: 'ACTIVE' }))
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    mockApi({ 'GET /api/meta': testMeta })
    const ui = await AdminLayout({ children: <div>admin content</div> })
    render(ui)

    expect(screen.getByTestId('pull-to-refresh')).toBeInTheDocument()
  })

  it.each([
    ['일반 사용자 토큰', jwt({ role: 'USER', status: 'ACTIVE' })],
    ['토큰 없음', undefined],
  ])('%s이면 관리자 화면을 그리지 않고 notFound로 끝낸다', async (_label, token) => {
    vi.mocked(getAuthToken).mockResolvedValue(token)

    await expect(AdminLayout({ children: <div>admin content</div> })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(notFoundMock).toHaveBeenCalledOnce()
  })
})
