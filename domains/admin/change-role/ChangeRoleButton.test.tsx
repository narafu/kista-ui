import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { ChangeRoleButton } from './ChangeRoleButton'

const ROLE = 'PATCH /api/admin/users/{userId}/role' as const

describe('ChangeRoleButton', () => {
  it('opens a confirmation dialog without triggering the mutation on click', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [ROLE]: undefined })

    renderApp(<ChangeRoleButton nickname="홍길동" userId="user-1" currentRole="USER" />)

    await user.click(screen.getByRole('button', { name: '관리자로 변경' }))

    expect(screen.getByText('역할을 변경하시겠습니까?')).toBeInTheDocument()
    expect(screen.getByText(/관리자는 모든 관리자 기능에 접근할 수 있습니다/)).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('changes a USER to ADMIN on confirm', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [ROLE]: undefined })

    renderApp(<ChangeRoleButton nickname="홍길동" userId="user-1" currentRole="USER" />)

    await user.click(screen.getByRole('button', { name: '관리자로 변경' }))
    await user.click(screen.getByRole('button', { name: '변경' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/admin/users/user-1/role', body: { role: 'ADMIN' } })
  })

  it('changes an ADMIN back to USER on confirm', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [ROLE]: undefined })

    renderApp(<ChangeRoleButton nickname="홍길동" userId="user-2" currentRole="ADMIN" />)

    await user.click(screen.getByRole('button', { name: '일반 사용자로 변경' }))
    await user.click(screen.getByRole('button', { name: '변경' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/admin/users/user-2/role', body: { role: 'USER' } })
  })

  it('does not trigger the mutation when the dialog is cancelled', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [ROLE]: undefined })

    renderApp(<ChangeRoleButton nickname="홍길동" userId="user-3" currentRole="USER" />)

    await user.click(screen.getByRole('button', { name: '관리자로 변경' }))
    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(requests).toHaveLength(0)
  })

  it('막는 이유가 있으면 버튼을 끄고 이유를 알리며 요청을 보내지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [ROLE]: undefined })

    renderApp(<ChangeRoleButton nickname="홍길동" userId="admin-1" currentRole="ADMIN" disabledReason="자신의 역할은 변경할 수 없습니다" />)

    const button = screen.getByRole('button', { name: '일반 사용자로 변경' })
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription('자신의 역할은 변경할 수 없습니다')

    await user.click(button)

    expect(requests).toHaveLength(0)
  })
})
