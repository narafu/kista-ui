import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import AdminLayout from './layout'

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
  getAuthToken: vi.fn().mockResolvedValue('token'),
}))

describe('AdminLayout', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('renders pull-to-refresh for admin pages', async () => {
    // AdminLayout은 async Server Component라 RTL의 render()가 직접 다루지 못한다 —
    // 컴포넌트 호출을 먼저 await해 반환된 엘리먼트를 render()에 넘긴다.
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    mockApi({ 'GET /api/meta': testMeta })
    const ui = await AdminLayout({ children: <div>admin content</div> })
    render(ui)

    expect(screen.getByTestId('pull-to-refresh')).toBeInTheDocument()
  })
})
