import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AcceptInvitationForm } from './AcceptInvitationForm'

describe('AcceptInvitationForm', () => {
  it('코드를 넣고 참여하면 수락 요청을 보내고 입력을 비운다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ 'PATCH /api/finance/invitations/{code}': { id: 'g1', name: '우리집' } })
    renderApp(<AcceptInvitationForm />)

    await user.type(screen.getByLabelText('초대 코드가 있으신가요?'), ' ABC123 ')
    await user.click(screen.getByRole('button', { name: '참여' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('그룹에 참여했습니다'))
    const posts = requests.filter((r) => r.method === 'PATCH')
    expect(posts).toHaveLength(1)
    expect(posts[0].path).toBe('/api/finance/invitations/ABC123')
    expect(posts[0].body).toEqual({ status: 'ACCEPTED' })
    expect(screen.getByLabelText('초대 코드가 있으신가요?')).toHaveValue('')
  })

  it('빈 코드로 제출하면 필드 오류가 보이고 요청이 나가지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ 'PATCH /api/finance/invitations/{code}': { id: 'g1', name: '우리집' } })
    renderApp(<AcceptInvitationForm />)

    await user.click(screen.getByRole('button', { name: '참여' }))

    expect(await screen.findByText('초대 코드를 입력하세요.')).toBeInTheDocument()
    expect(requests.filter((r) => r.method === 'PATCH')).toHaveLength(0)
  })

  it('해체된 그룹·떠난 발급자의 초대는 서버 409 detail을 그대로 토스트하고 입력을 남긴다', async () => {
    const user = userEvent.setup()
    mockApi({ 'PATCH /api/finance/invitations/{code}': apiError(409, { detail: '해체된 그룹의 초대입니다' }) })
    renderApp(<AcceptInvitationForm />)

    await user.type(screen.getByLabelText('초대 코드가 있으신가요?'), 'ABC123')
    await user.click(screen.getByRole('button', { name: '참여' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('해체된 그룹의 초대입니다'))
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.getByLabelText('초대 코드가 있으신가요?')).toHaveValue('ABC123')
  })
})

