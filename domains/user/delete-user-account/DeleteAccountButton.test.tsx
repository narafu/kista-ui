import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { DeleteAccountButton } from './DeleteAccountButton'

describe('DeleteAccountButton', () => {
  it('does not call the delete API just by opening the confirmation dialog', async () => {
    const { requests } = mockApi({ 'DELETE /api/auth/me': undefined as never })
    const user = userEvent.setup()

    renderApp(<DeleteAccountButton />)

    await user.click(screen.getByRole('button', { name: '회원 탈퇴' }))

    expect(screen.getByText('정말 탈퇴하시겠습니까?')).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('sends DELETE /api/auth/me when the withdrawal is confirmed', async () => {
    const { requests } = mockApi({ 'DELETE /api/auth/me': undefined as never })
    const user = userEvent.setup()

    renderApp(<DeleteAccountButton />)

    await user.click(screen.getByRole('button', { name: '회원 탈퇴' }))
    expect(screen.getByText(/가계부 기록/, { selector: '[role=alertdialog] *' })).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toHaveTextContent('증권사 앱에서 확인하세요')
    const confirm = screen.getByRole('button', { name: '탈퇴 확인' })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: '회원 탈퇴 입력' }), '회원 탈퇴')
    await user.click(confirm)

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'DELETE', path: '/api/auth/me' })
  })

  it('does not call the delete API when cancelled', async () => {
    const { requests } = mockApi({ 'DELETE /api/auth/me': undefined as never })
    const user = userEvent.setup()

    renderApp(<DeleteAccountButton />)

    await user.click(screen.getByRole('button', { name: '회원 탈퇴' }))
    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(requests).toHaveLength(0)
    expect(screen.queryByText('정말 탈퇴하시겠습니까?')).not.toBeInTheDocument()
  })
})
