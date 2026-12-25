import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it, onTestFinished } from 'vitest'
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

  it('무그룹 사용자가 처음 발급한 초대 코드는 그룹이 생겨도 다이얼로그를 닫을 때까지 보인다', async () => {
    const user = userEvent.setup()
    // 발급 전엔 무그룹, 발급 뒤엔 서버가 만든 그룹 하나를 돌려준다
    let issued = false
    setup({
      members: [{ userId: me.id, role: 'OWNER' }],
      handlers: {
        'GET /api/finance/groups': () => ({ items: issued ? [sharedGroup] : [] }),
        'POST /api/finance/groups/{id}/invitations': () => {
          issued = true
          return { code: 'ABCD-1234', expiresAt: '2026-12-22T00:00:00Z' }
        },
      },
    })
    renderApp(<GroupManager />)

    await user.click(await screen.findByRole('button', { name: '초대 코드 발급' }))
    await user.click(await screen.findByRole('button', { name: '발급하기' }))

    expect(await screen.findByText('ABCD-1234')).toBeInTheDocument()
    // 발급 직후 무효화로 뒤쪽 화면이 그룹 화면으로 바뀌어도 코드가 남는다
    await screen.findByRole('button', { name: '그룹 탈퇴', hidden: true })
    expect(screen.getByText('ABCD-1234')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: '그룹 탈퇴' })).toBeInTheDocument()
  })

  it('초대 다이얼로그가 닫히는 동안에는 발급하기를 눌러도 코드를 더 발급하지 않는다', async () => {
    // jsdom에는 getAnimations가 없어 바로 사라진다. 실제 브라우저처럼 닫힌 뒤에도 잠깐 남아 있게 한다
    Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] })
    onTestFinished(() => { Reflect.deleteProperty(Element.prototype, 'getAnimations') })
    const user = userEvent.setup()
    let issued = 0
    setup({
      members: [{ userId: me.id, role: 'OWNER' }],
      handlers: {
        'POST /api/finance/groups/{id}/invitations': () => {
          issued += 1
          return { code: 'ABCD-1234', expiresAt: '2026-12-22T00:00:00Z' }
        },
      },
    })
    renderApp(<GroupManager />)

    await user.click(await screen.findByRole('button', { name: '초대 코드 발급' }))
    await user.click(await screen.findByRole('button', { name: '발급하기' }))
    await screen.findByText('ABCD-1234')

    // 닫힘 애니메이션이 끝나기 전에 바로 누른다
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: '발급하기', hidden: true }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(issued).toBe(1)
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
    expect(screen.queryByLabelText('초대 코드가 있으신가요?')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '참여' })).not.toBeInTheDocument()
  })

  it('그룹 목록 조회에 실패하면 오류를 표시하고 다른 그룹 참여 폼을 띄우지 않는다', async () => {
    setup({ handlers: { 'GET /api/finance/groups': apiError(500) } })
    renderApp(<GroupManager />)

    expect(await screen.findByText('그룹 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByLabelText('초대 코드가 있으신가요?')).not.toBeInTheDocument()
  })

  it('추방 버튼은 누구를 추방하는지 이름으로 구분되고, 확인하면 그 사람의 userId로 DELETE를 보낸다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      members: [{ userId: me.id, role: 'OWNER' }, { userId: 'user-a', role: 'MEMBER', nickname: '가람' }, { userId: 'user-b', role: 'MEMBER', nickname: '나래' }],
      handlers: { 'DELETE /api/finance/groups/{id}/members/{userId}': undefined as never },
    })
    renderApp(<GroupManager />)

    expect(await screen.findByRole('button', { name: '가람 추방' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '나래 추방' }))
    expect(await screen.findByText('나래님을 추방하시겠습니까?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '추방' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('나래님을 추방했습니다'))
    expect(requests.find((r) => r.method === 'DELETE')?.path).toBe('/api/finance/groups/group-shared/members/user-b')
  })

  it.each([
    ['다른 멤버가 있으면 남은 멤버가 계속 본다고', { members: [{ userId: me.id, role: 'OWNER' as const }, { userId: 'user-other', role: 'MEMBER' as const }] }, '탈퇴하면 이 그룹에 공유한 데이터를 더 이상 볼 수 없습니다. 데이터 자체는 삭제되지 않고 남은 멤버가 계속 볼 수 있습니다.'],
    ['마지막 멤버면 그룹이 없어진다고', { members: [{ userId: me.id, role: 'OWNER' as const }] }, '마지막 멤버라 탈퇴하면 그룹이 없어지고, 그룹에 저장한 기록은 아무도 다시 볼 수 없습니다. 남길 기록은 먼저 개인 소유로 되돌리세요.'],
    ['멤버를 불러오지 못했으면 두 경우를 모두', { handlers: { 'GET /api/finance/groups/{id}/members': apiError(500) } }, '탈퇴하면 이 그룹에 공유한 데이터를 더 이상 볼 수 없습니다. 남은 멤버가 없으면 그룹이 없어지고, 그룹에 저장한 기록은 아무도 다시 볼 수 없습니다.'],
  ])('탈퇴 확인은 %s 알린다', async (_name, options, description) => {
    const user = userEvent.setup()
    setup(options)
    renderApp(<GroupManager />)

    if ('members' in options) await screen.findByText('나')
    else await screen.findByText('멤버 목록을 불러오지 못했습니다.')
    await user.click(await screen.findByRole('button', { name: '그룹 탈퇴' }))

    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(description)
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
