import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AppErrorLog } from '@domains/admin/model/types'
import { ErrorLogsSectionClient } from './ErrorLogsSectionClient'

const DELETE = 'DELETE /api/admin/logs/errors/{id}' as const

const logs: AppErrorLog[] = [
  {
    id: 'log-1',
    errorType: 'API',
    message: 'first',
    stackTrace: 'trace-1',
    context: {},
    createdAt: '2026-07-02T00:00:00Z',
  },
  {
    id: 'log-2',
    errorType: 'AUTH',
    message: 'second',
    stackTrace: 'trace-2',
    context: {},
    createdAt: '2026-07-02T01:00:00Z',
  },
]

describe('ErrorLogsSectionClient', () => {
  it('selects all loaded logs with the master checkbox', async () => {
    const user = userEvent.setup()

    renderApp(<ErrorLogsSectionClient logs={logs} />)

    await user.click(screen.getByRole('checkbox', { name: '불러온 오류 로그 전체 선택' }))

    expect(screen.getByRole('checkbox', { name: /오류 로그 선택 API/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /오류 로그 선택 AUTH/ })).toBeChecked()
    expect(screen.getByText('2건 선택됨')).toBeInTheDocument()
  })

  it('toggles the stack trace of a log', async () => {
    const user = userEvent.setup()

    renderApp(<ErrorLogsSectionClient logs={logs} />)

    const summary = screen.getAllByText('스택트레이스', { selector: 'summary', exact: false })[0]
    expect(summary.closest('details')).not.toHaveAttribute('open')

    await user.click(summary)

    expect(summary.closest('details')).toHaveAttribute('open')
    expect(screen.getByText('trace-1')).toBeVisible()
  })

  it('shows a placeholder instead of the toggle when the stack trace is empty', () => {
    renderApp(<ErrorLogsSectionClient logs={[{ ...logs[0], stackTrace: null }]} />)

    expect(screen.queryByText('스택트레이스', { selector: 'summary', exact: false })).not.toBeInTheDocument()
    expect(screen.getByText('스택트레이스 없음')).toBeInTheDocument()
  })

  it('soft deletes selected logs without refreshing the route', async () => {
    const user = userEvent.setup()
    const { requests } = mockApi({ [DELETE]: undefined })

    renderApp(<ErrorLogsSectionClient logs={logs} />)

    await user.click(screen.getByRole('checkbox', { name: /오류 로그 선택 API/ }))
    // 일부만 선택하면 전체 선택은 indeterminate(mixed)
    expect(screen.getByRole('checkbox', { name: '불러온 오류 로그 전체 선택' })).toHaveAttribute('aria-checked', 'mixed')
    await user.click(screen.getByRole('button', { name: '선택 1건 삭제' }))
    await user.click(screen.getByRole('button', { name: '삭제' }))

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('1건을 삭제했습니다')
    })
    expect(requests.map((r) => r.path)).toEqual(['/api/admin/logs/errors/log-1'])
    expect(useRouter().refresh).not.toHaveBeenCalled()
  })

  it('reports partial failures without refreshing the route', async () => {
    const user = userEvent.setup()
    mockApi({ [DELETE]: (req) => (req.params.id === 'log-1' ? undefined : apiError(500)) })

    renderApp(<ErrorLogsSectionClient logs={logs} />)

    await user.click(screen.getByRole('checkbox', { name: '불러온 오류 로그 전체 선택' }))
    await user.click(screen.getByRole('button', { name: '선택 2건 삭제' }))
    await user.click(screen.getByRole('button', { name: '삭제' }))

    await waitFor(() => {
      expect(toast.warning).toHaveBeenCalledWith('1건 삭제, 1건 실패')
    })
    expect(useRouter().refresh).not.toHaveBeenCalled()
  })
})
