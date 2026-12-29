import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { toast } from 'sonner'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AdminUsersContent } from './AdminUsersContent'

// 상태 필터는 URL(?status=)에 둔다 — 테스트끼리 새지 않게 매번 다시 연다
const visit = (search = '') => window.history.replaceState(null, '', `/admin/users${search}`)

const pendingUser = { id: 'user-1', nickname: '홍길동', status: 'PENDING', role: 'USER', createdAt: '2026-12-01T00:00:00' }

const USERS = { 'GET /api/admin/users': { items: [pendingUser], hasMore: false } as never }
const STATS = { totalUsers: 1, pendingCount: 1, activeCount: 0, rejectedCount: 0, totalAccounts: 0 }

// PC 표와 모바일 카드가 함께 그려진다 — 표 안에서만 찾는다
const table = () => within(screen.getByRole('table'))

describe('AdminUsersContent', () => {
  beforeEach(() => visit('?status=PENDING'))

  it('상태 필터 값을 목록 조회 status 쿼리로 보낸다', async () => {
    const { requests } = mockApi({ ...USERS, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId={null} range="all" rangeParams={{}} />)

    expect((await screen.findAllByText('홍길동'))[0]).toBeInTheDocument()
    expect(requests.find((r) => r.path === '/api/admin/users')?.query.get('status')).toBe('PENDING')
    // 다른 관리자 목록과 같은 한 번에 받는 건수(서버 기본값 50이 아니라)
    expect(requests.find((r) => r.path === '/api/admin/users')?.query.get('size')).toBe('10')
    expect(screen.getByRole('button', { name: '승인 대기', pressed: true })).toBeInTheDocument()
  })

  it('기간 프리셋은 range 코드로, custom은 from/to로 목록 조회에 싣는다', async () => {
    const { requests } = mockApi({ ...USERS, 'GET /api/admin/dashboard/stats': STATS })
    const { unmount } = renderApp(<AdminUsersContent currentUserId={null} range="30d" rangeParams={{ range: 'LAST_30_DAYS' }} />)
    await screen.findAllByText('홍길동')
    const preset = requests.find((r) => r.path === '/api/admin/users')!.query
    expect(preset.get('range')).toBe('LAST_30_DAYS')
    expect(preset.has('from')).toBe(false)
    expect(preset.has('to')).toBe(false)
    unmount()

    requests.length = 0
    renderApp(<AdminUsersContent currentUserId={null} range="custom" from="2026-01-01" to="2026-01-31" rangeParams={{ from: '2026-01-01', to: '2026-01-31' }} />)
    await screen.findAllByText('홍길동')
    const custom = requests.find((r) => r.path === '/api/admin/users')!.query
    expect(custom.get('from')).toBe('2026-01-01')
    expect(custom.get('to')).toBe('2026-01-31')
    expect(custom.has('range')).toBe(false)
  })

  it('필터를 고르면 URL ?status=를 바꿔 목록을 다시 받고 전체는 파라미터를 지운다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ ...USERS, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId={null} range="all" rangeParams={{}} />)
    await screen.findAllByText('홍길동')

    await user.click(screen.getByRole('button', { name: '반려' }))
    expect(window.location.search).toBe('?status=REJECTED')
    await waitFor(() => expect(requests.filter((r) => r.path === '/api/admin/users').at(-1)?.query.get('status')).toBe('REJECTED'))
    await user.click(screen.getAllByRole('button', { name: '전체' })[0])
    expect(window.location.search).toBe('')
  })

  it('대기 사용자 행에서 승인하면 status ACTIVE로 PATCH한다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({
      ...USERS,
      'GET /api/admin/dashboard/stats': STATS,
      'PATCH /api/admin/users/{userId}/status': undefined,
    })
    renderApp(<AdminUsersContent currentUserId={null} range="all" rangeParams={{}} />)
    await screen.findAllByText('홍길동')

    await user.click(table().getByRole('button', { name: '승인' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '승인' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'PATCH')).toBe(true))
    expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: '/api/admin/users/user-1/status', body: { status: 'ACTIVE' } })
  })

  it('승인한 행이 통계보다 먼저 목록에서 사라져도 완료를 알린다', async () => {
    const user = userEvent.setup()
    let approved = false
    const queryClient = createQueryClient()
    mockApi({
      'GET /api/admin/users': (() => ({ items: approved ? [] : [pendingUser], hasMore: false })) as never,
      'PATCH /api/admin/users/{userId}/status': (() => { approved = true; return undefined }) as never,
      'GET /api/admin/dashboard/stats': (async () => {
        if (approved) await waitFor(() => expect(screen.queryByText('홍길동')).not.toBeInTheDocument())
        return STATS
      }) as never,
    })
    renderApp(<AdminUsersContent currentUserId={null} range="all" rangeParams={{}} />, { queryClient })
    await screen.findAllByText('홍길동')
    await user.click(table().getByRole('button', { name: '승인' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '승인' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('홍길동 님을 승인했습니다'))
  })

  it('반려한 사용자를 다시 승인할 수 있다(거절은 다시 누를 수 없다)', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({
      'GET /api/admin/users': { items: [{ ...pendingUser, status: 'REJECTED' }], hasMore: false } as never,
      'GET /api/admin/dashboard/stats': STATS,
      'PATCH /api/admin/users/{userId}/status': undefined,
    })
    renderApp(<AdminUsersContent currentUserId={null} range="all" rangeParams={{}} />)
    await screen.findAllByText('홍길동')
    expect(table().queryByRole('button', { name: '거절' })).not.toBeInTheDocument()
    await user.click(table().getByRole('button', { name: '승인' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '승인' }))
    await waitFor(() => expect(requests.find((r) => r.method === 'PATCH')).toMatchObject({ path: '/api/admin/users/user-1/status', body: { status: 'ACTIVE' } }))
  })

  it('승인 전 사용자와 본인 행은 역할 변경을 막는다', async () => {
    const activeSelf = { ...pendingUser, id: 'me', nickname: '나', status: 'ACTIVE', role: 'ADMIN' }
    const activeOther = { ...pendingUser, id: 'user-2', nickname: '김철수', status: 'ACTIVE' }
    mockApi({ 'GET /api/admin/users': { items: [pendingUser, activeSelf, activeOther], hasMore: false } as never, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId="me" range="all" rangeParams={{}} />)
    await screen.findAllByText('김철수')

    const toAdmin = table().getAllByRole('button', { name: '관리자로 변경' })
    expect(toAdmin[0]).toHaveAccessibleDescription('승인된 사용자만 역할을 바꿀 수 있습니다')
    expect(toAdmin[0]).toBeDisabled()
    expect(toAdmin[1]).toBeEnabled()
    expect(table().getByRole('button', { name: '일반 사용자로 변경' })).toHaveAccessibleDescription('자신의 역할은 변경할 수 없습니다')
  })

  it('마지막 접속을 날짜와 시각으로, 기록이 없으면 기록 없음으로 표와 카드에 보인다', async () => {
    const accessed = { ...pendingUser, lastAccessedAt: '2026-12-30T09:05:07.123456Z' }
    const unrecorded = { ...pendingUser, id: 'user-2', nickname: '김철수', lastAccessedAt: null }
    mockApi({ 'GET /api/admin/users': { items: [accessed, unrecorded], hasMore: false } as never, 'GET /api/admin/dashboard/stats': STATS })
    renderApp(<AdminUsersContent currentUserId={null} range="all" rangeParams={{}} />)
    await screen.findAllByText('김철수')

    expect(table().getByRole('columnheader', { name: '마지막 접속' })).toBeInTheDocument()
    const cards = within(screen.getByRole('list', { name: '사용자 목록' }))
    for (const view of [table(), cards]) {
      expect(view.getByText('2026. 12. 30. 오전 9:05:07')).toBeInTheDocument()
      expect(view.getByText('기록 없음')).toBeInTheDocument()
    }
  })
})
