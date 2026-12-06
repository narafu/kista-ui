import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { ApproveRejectButtons } from './ApproveRejectButtons'

const STATUS = 'PATCH /api/admin/users/{userId}/status' as const

describe('ApproveRejectButtons', () => {
  it('opens a confirmation dialog without sending a request on click', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({})

    renderApp(<ApproveRejectButtons userId="user-1" nickname="홍길동" />)

    await user.click(screen.getByRole('button', { name: '승인' }))

    expect(screen.getByText('가입을 승인하시겠습니까?')).toBeInTheDocument()
    expect(screen.getByText(/홍길동/)).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('sends status ACTIVE for the userId on approve confirm', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [STATUS]: undefined })

    renderApp(<ApproveRejectButtons userId="user-1" nickname="홍길동" />)

    await user.click(screen.getByRole('button', { name: '승인' }))
    await user.click(screen.getByRole('button', { name: '승인' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/admin/users/user-1/status', body: { status: 'ACTIVE' } })
  })

  it('does not send a request when the approve dialog is cancelled', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({})

    renderApp(<ApproveRejectButtons userId="user-3" nickname="이영희" />)

    await user.click(screen.getByRole('button', { name: '승인' }))
    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(requests).toHaveLength(0)
  })

  it('opens a confirmation dialog for reject without sending a request', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({})

    renderApp(<ApproveRejectButtons userId="user-2" nickname="김철수" />)

    await user.click(screen.getByRole('button', { name: '거절' }))

    expect(screen.getByText('가입을 거절하시겠습니까?')).toBeInTheDocument()
    expect(screen.getByText(/김철수/)).toBeInTheDocument()
    expect(requests).toHaveLength(0)
  })

  it('sends status REJECTED for the userId on reject confirm', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [STATUS]: undefined })

    renderApp(<ApproveRejectButtons userId="user-2" nickname="김철수" />)

    await user.click(screen.getByRole('button', { name: '거절' }))
    await user.click(screen.getByRole('button', { name: '거절' }))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/admin/users/user-2/status', body: { status: 'REJECTED' } })
  })

  it('does not send a request when the reject dialog is cancelled', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({})

    renderApp(<ApproveRejectButtons userId="user-4" nickname="박민수" />)

    await user.click(screen.getByRole('button', { name: '거절' }))
    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(requests).toHaveLength(0)
  })

  it('disables both buttons while a request is pending', async () => {
    const user = userEvent.setup()
    mockApi({ [STATUS]: () => new Promise<never>(() => {}) })

    renderApp(<ApproveRejectButtons userId="user-5" nickname="박민수" />)

    await user.click(screen.getByRole('button', { name: '승인' }))
    await user.click(screen.getByRole('button', { name: '승인' }))

    await waitFor(() => expect(screen.getByRole('button', { name: '거절', hidden: true })).toHaveAttribute('aria-disabled', 'true'))
  })
})
