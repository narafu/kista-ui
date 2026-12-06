import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { WithdrawUserButton } from './WithdrawUserButton'

describe('WithdrawUserButton', () => {
  it('opens the forced-withdraw modal for other users', async () => {
    const user = userEvent.setup()
    mockApi({})

    renderApp(<WithdrawUserButton userId="user-1" nickname="홍길동" />)

    await user.click(screen.getByRole('button', { name: '탈퇴' }))

    expect(screen.getByText('회원을 탈퇴 처리하시겠습니까?')).toBeInTheDocument()
    expect(screen.getByText(/홍길동/)).toBeInTheDocument()
  })

  it('sends DELETE for the userId on confirm', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ 'DELETE /api/admin/users/{userId}': undefined })

    renderApp(<WithdrawUserButton userId="user-1" nickname="홍길동" />)

    await user.click(screen.getByRole('button', { name: '탈퇴' }))
    await user.click(screen.getByRole('button', { name: '탈퇴 처리' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'DELETE', path: '/api/admin/users/user-1' })
  })

  it('disables the button for the current admin account', () => {
    mockApi({})
    renderApp(<WithdrawUserButton userId="admin-1" nickname="관리자" isSelf />)

    expect(screen.getByRole('button', { name: '탈퇴' })).toBeDisabled()
    expect(screen.queryByText('회원 강제 탈퇴')).not.toBeInTheDocument()
  })
})
