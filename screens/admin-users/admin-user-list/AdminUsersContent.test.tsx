import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AdminUsersContent } from './AdminUsersContent'

const replace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/admin/users',
  useSearchParams: () => new URLSearchParams('status=PENDING'),
}))

const pendingUser = { id: 'user-1', nickname: '홍길동', status: 'PENDING', role: 'USER', createdAt: '2026-12-01T00:00:00' }

const USERS = { 'GET /api/admin/users': { items: [pendingUser], hasMore: false } as never }
const STATS = { totalUsers: 1, pendingCount: 1, activeCount: 0, rejectedCount: 0, totalAccounts: 0 }

describe('AdminUsersContent', () => {
  it('상태 필터 값을 목록 조회 status 쿼리로 보낸다', async () => {
    const { requests } = mockApi({ ...USERS, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId={null} range="all" queryParams={{ status: 'PENDING' }} />)

    expect(await screen.findByText('홍길동')).toBeInTheDocument()
    expect(requests.find((r) => r.path === '/api/admin/users')?.query.get('status')).toBe('PENDING')
    // 다른 관리자 목록과 같은 한 번에 받는 건수(서버 기본값 50이 아니라)
    expect(requests.find((r) => r.path === '/api/admin/users')?.query.get('size')).toBe('10')
    expect(screen.getByRole('button', { name: '승인 대기', pressed: true })).toBeInTheDocument()
  })

  it('기간 프리셋은 range 코드로, custom은 from/to로 목록 조회에 싣는다', async () => {
    const { requests } = mockApi({ ...USERS, 'GET /api/admin/dashboard/stats': STATS })
    const { unmount } = renderApp(<AdminUsersContent currentUserId={null} range="30d" queryParams={{ range: 'LAST_30_DAYS' }} />)
    await screen.findByText('홍길동')
    const preset = requests.find((r) => r.path === '/api/admin/users')!.query
    expect(preset.get('range')).toBe('LAST_30_DAYS')
    expect(preset.has('from')).toBe(false)
    expect(preset.has('to')).toBe(false)
    unmount()

    requests.length = 0
    renderApp(<AdminUsersContent currentUserId={null} range="custom" from="2026-01-01" to="2026-01-31" queryParams={{ from: '2026-01-01', to: '2026-01-31' }} />)
    await screen.findByText('홍길동')
    const custom = requests.find((r) => r.path === '/api/admin/users')!.query
    expect(custom.get('from')).toBe('2026-01-01')
    expect(custom.get('to')).toBe('2026-01-31')
    expect(custom.has('range')).toBe(false)
  })

  it('필터를 고르면 ?status=로 이동하고 전체는 파라미터를 지운다', async () => {
    const user = userEvent.setup()
    mockApi({ ...USERS, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId={null} range="all" queryParams={{ status: 'PENDING' }} />)
    await screen.findByText('홍길동')

    await user.click(screen.getByRole('button', { name: '반려' }))
    expect(replace).toHaveBeenLastCalledWith('/admin/users?status=REJECTED')
    await user.click(screen.getAllByRole('button', { name: '전체' })[0])
    expect(replace).toHaveBeenLastCalledWith('/admin/users')
  })

  it('대기 사용자 행에서 승인하면 status ACTIVE로 PATCH한다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({
      ...USERS,
      'GET /api/admin/dashboard/stats': STATS,
      'PATCH /api/admin/users/{userId}/status': undefined,
    })
    renderApp(<AdminUsersContent currentUserId={null} range="all" queryParams={{ status: 'PENDING' }} />)
    await screen.findByText('홍길동')

    await user.click(screen.getByRole('button', { name: '승인' }))
    await user.click(screen.getByRole('button', { name: '승인' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'PATCH')).toBe(true))
    expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: '/api/admin/users/user-1/status', body: { status: 'ACTIVE' } })
  })

  it('승인 전 사용자와 본인 행은 역할 변경을 막는다', async () => {
    const activeSelf = { ...pendingUser, id: 'me', nickname: '나', status: 'ACTIVE', role: 'ADMIN' }
    const activeOther = { ...pendingUser, id: 'user-2', nickname: '김철수', status: 'ACTIVE' }
    mockApi({ 'GET /api/admin/users': { items: [pendingUser, activeSelf, activeOther], hasMore: false } as never, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId="me" range="all" queryParams={{}} />)
    await screen.findByText('김철수')

    const toAdmin = screen.getAllByRole('button', { name: '→ 관리자' })
    expect(toAdmin[0]).toHaveAccessibleDescription('승인된 사용자만 역할을 바꿀 수 있습니다')
    expect(toAdmin[0]).toBeDisabled()
    expect(toAdmin[1]).toBeEnabled()
    expect(screen.getByRole('button', { name: '→ 일반 사용자' })).toHaveAccessibleDescription('자신의 역할은 변경할 수 없습니다')
  })
})
