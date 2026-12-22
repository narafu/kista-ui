import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { ReapplyButton } from './ReapplyButton'

const { reapplyMock } = vi.hoisted(() => ({ reapplyMock: vi.fn() }))
vi.mock('@domains/user/api', () => ({ reapply: reapplyMock }))

const MINUTE = 60_000
const later = (minutes: number) => new Date(Date.now() + minutes * MINUTE).toISOString()

function setup(availableAt: string | null) {
  const me = { reapplyAvailableAt: availableAt }
  const api = mockApi({ 'GET /api/auth/me': () => ({ ...me }) as never })
  return { me, api }
}

describe('ReapplyButton', () => {
  beforeEach(() => { reapplyMock.mockReset().mockResolvedValue(undefined) })
  afterEach(() => vi.useRealTimers())

  it('재신청하면 알리고, 새로 받은 대기 시간만큼 버튼을 잠근다', async () => {
    const { me } = setup(null)
    reapplyMock.mockImplementation(async () => { me.reapplyAvailableAt = later(60) })
    renderApp(<ReapplyButton />)

    await userEvent.click(screen.getByRole('button', { name: '승인 재신청' }))

    expect(await screen.findByRole('button', { name: '1시간 후 재신청 가능' })).toHaveAttribute('aria-disabled', 'true')
    expect(toast.success).toHaveBeenCalledWith('승인 재신청을 완료했습니다')
    expect(useRouter().push).not.toHaveBeenCalled()
  })

  it('redirectTo가 있으면 재신청 뒤 그 화면으로 간다', async () => {
    setup(null)
    renderApp(<ReapplyButton redirectTo="/pending" />)
    await userEvent.click(screen.getByRole('button', { name: '승인 재신청' }))
    await waitFor(() => expect(useRouter().push).toHaveBeenCalledWith('/pending'))
  })

  it('실패하면 알리고 이동하지 않으며 다시 누를 수 있다', async () => {
    setup(null)
    reapplyMock.mockRejectedValue(new Error('network error'))
    renderApp(<ReapplyButton redirectTo="/pending" />)
    await userEvent.click(screen.getByRole('button', { name: '승인 재신청' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('재신청하지 못했습니다. 잠시 후 다시 시도해주세요.'))
    expect(useRouter().push).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '승인 재신청' })).not.toHaveAttribute('aria-disabled', 'true')
  })

  it.each([
    [30, '30분 후 재신청 가능'],
    [60, '1시간 후 재신청 가능'],
    [90, '1시간 30분 후 재신청 가능'],
    [1440, '24시간 후 재신청 가능'],
  ])('%i분 남았으면 "%s"로 잠그고 요청하지 않는다', async (minutes, name) => {
    setup(later(minutes))
    renderApp(<ReapplyButton />)
    await userEvent.click(await screen.findByRole('button', { name }))
    expect(reapplyMock).not.toHaveBeenCalled()
  })

  it('시간이 지나면 새로고침 없이 줄어들고, 다 지나면 열린다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    setup(later(2))
    renderApp(<ReapplyButton />)
    await screen.findByRole('button', { name: '2분 후 재신청 가능' })
    await act(() => vi.advanceTimersByTimeAsync(MINUTE + 10_000))
    expect(screen.getByRole('button', { name: '1분 후 재신청 가능' })).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    expect(screen.getByRole('button', { name: '승인 재신청' })).toBeEnabled()
  })
})
