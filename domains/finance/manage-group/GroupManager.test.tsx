import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { GroupManager } from './GroupManager'
import type { FinanceGroup, FinanceGroupMember } from '@domains/finance/model/types'

const sharedGroup: FinanceGroup = { id: 'group-shared', name: '가계부' }
const me = { id: 'user-me' }

// 1인 1그룹 정책 — groups는 0개(개인) 또는 1개(그룹 소속)뿐이다.
function setup({ groups = [sharedGroup], members = [], handlers = {} }: { groups?: FinanceGroup[]; members?: FinanceGroupMember[]; handlers?: Parameters<typeof mockApi>[0] } = {}) {
  return mockApi({
    'GET /api/finance/groups': { items: groups },
    'GET /api/finance/groups/{id}/members': { items: members },
    'GET /api/auth/me': me as never,
    ...handlers,
  })
}

describe('GroupManager', () => {
  it('OWNER에게는 초대 코드 발급 버튼과 그룹 탈퇴 버튼을 모두 보여준다', async () => {
    setup({ members: [{ userId: me.id, role: 'OWNER' }, { userId: 'user-other', role: 'MEMBER' }] })
    renderApp(<GroupManager />)

    expect(await screen.findByRole('button', { name: '초대 코드 발급' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '그룹 탈퇴' })).toBeInTheDocument()
  })

  it('일반 멤버에게는 그룹 탈퇴 버튼을 보여주고 초대 코드 발급 버튼은 숨긴다', async () => {
    setup({ members: [{ userId: 'user-owner', role: 'OWNER' }, { userId: me.id, role: 'MEMBER' }] })
    renderApp(<GroupManager />)

    expect(await screen.findByRole('button', { name: '그룹 탈퇴' })).toBeInTheDocument()
    expect(await screen.findByText('user-own')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '초대 코드 발급' })).not.toBeInTheDocument()
  })

  it('무그룹(개인) 상태에서는 초대 코드 발급 버튼만 보여주고 멤버/탈퇴 UI는 없다(그룹 생성의 유일한 경로)', async () => {
    setup({ groups: [] })
    renderApp(<GroupManager />)

    expect(await screen.findByRole('button', { name: '초대 코드 발급' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '그룹 탈퇴' })).not.toBeInTheDocument()
  })

  it('멤버 목록에 nickname 미제공 시 userId 앞 8자와 role, 나 배지를 보여준다', async () => {
    setup({ members: [{ userId: me.id, role: 'OWNER' }, { userId: 'user-other-uuid', role: 'MEMBER' }] })
    renderApp(<GroupManager />)

    expect(await screen.findByText(me.id.slice(0, 8))).toBeInTheDocument()
    expect(screen.getByText('나')).toBeInTheDocument()
    expect(screen.getByText('user-oth')).toBeInTheDocument()
    // role 코드 원문 대신 라벨을 보여준다
    expect(screen.getByText('소유자')).toBeInTheDocument()
    // 섹션 라벨 "멤버"와 역할 배지 "멤버"가 함께 있다
    expect(screen.getAllByText('멤버')).toHaveLength(2)
    expect(screen.queryByText('OWNER')).not.toBeInTheDocument()
  })

  it('그룹 목록 로딩 중에는 로딩 표시만 하고 다른 그룹 참여 폼을 띄우지 않는다', () => {
    setup()
    renderApp(<GroupManager />)

    expect(screen.getByRole('heading', { name: '그룹' })).toBeInTheDocument()
    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()
    expect(screen.queryByText('다른 그룹 초대 코드로 참여')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '참여' })).not.toBeInTheDocument()
  })

  it('그룹 목록 조회에 실패하면 오류를 표시하고 다른 그룹 참여 폼을 띄우지 않는다', async () => {
    setup({ handlers: { 'GET /api/finance/groups': apiError(500) } })
    renderApp(<GroupManager />)

    expect(await screen.findByText('그룹 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByText('다른 그룹 초대 코드로 참여')).not.toBeInTheDocument()
  })

  it('그룹 탈퇴를 확인하면 내 userId로 멤버 DELETE 요청을 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      members: [{ userId: 'user-owner', role: 'OWNER' }, { userId: me.id, role: 'MEMBER' }],
      handlers: { 'DELETE /api/finance/groups/{id}/members/{userId}': undefined },
    })
    renderApp(<GroupManager />)

    await user.click(await screen.findByRole('button', { name: '그룹 탈퇴' }))
    await user.click(await screen.findByRole('button', { name: '탈퇴' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('그룹에서 탈퇴했습니다'))
    expect(requests.filter((r) => r.method === 'DELETE').map((r) => r.path)).toEqual(['/api/finance/groups/group-shared/members/user-me'])
  })
})
