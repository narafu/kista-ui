import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { toast } from 'sonner'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { ToggleMonthlyCheckButton } from './ToggleMonthlyCheckButton'

const patch = (completed: boolean) => ({ 'PATCH /api/finance/monthly-closings/{month}': { month: '2026-08', completed } as never })

describe('ToggleMonthlyCheckButton', () => {
  it('미완료 상태에서 클릭하면 completed: true로 PATCH한다', async () => {
    const { requests } = mockApi(patch(true))
    renderApp(<ToggleMonthlyCheckButton month="2026-08" completed={false} />)

    await userEvent.click(screen.getByRole('button'))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/finance/monthly-closings/2026-08', body: { completed: true } })
  })

  it('완료 상태에서 클릭하면 completed: false로 PATCH한다', async () => {
    const { requests } = mockApi(patch(false))
    renderApp(<ToggleMonthlyCheckButton month="2026-08" completed />)

    await userEvent.click(screen.getByRole('button'))

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: '/api/finance/monthly-closings/2026-08', body: { completed: false } })
  })

  it('mutation 성공 시 성공 toast를 띄운다', async () => {
    mockApi(patch(true))
    renderApp(<ToggleMonthlyCheckButton month="2026-08" completed={false} />)

    await userEvent.click(screen.getByRole('button'))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('2026년 8월 기록 점검을 완료로 표시했습니다'))
  })

  it('aria-pressed로 현재 완료 상태를 노출한다', () => {
    mockApi({})
    renderApp(<ToggleMonthlyCheckButton month="2026-08" completed />)
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
  })

  it('완료 상태는 화면에 "완료됨"을 보이고, 접근 이름은 고정한 채 상태를 aria-pressed로만 읽힌다', () => {
    mockApi({})
    renderApp(<ToggleMonthlyCheckButton month="2026-08" completed />)
    const button = screen.getByRole('button', { name: '기록 점검 완료', pressed: true })
    expect(button).toHaveTextContent('기록 점검 완료됨')
  })

  it('미완료 상태는 화면에 완료 유도 문구를 보이고, 접근 이름은 같다(눌리지 않음)', () => {
    mockApi({})
    renderApp(<ToggleMonthlyCheckButton month="2026-08" completed={false} />)
    const button = screen.getByRole('button', { name: '기록 점검 완료', pressed: false })
    expect(button).toHaveTextContent('기록 점검 완료로 표시')
  })
})
