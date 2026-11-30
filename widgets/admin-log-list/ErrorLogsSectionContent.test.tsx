import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AppErrorLog } from '@entities/admin'
import { ErrorLogsSectionContent } from './ErrorLogsSectionContent'

vi.mock('@features/admin/error-logs', () => ({
  ErrorLogsSectionClient: ({ logs }: { logs: AppErrorLog[] }) => <div>{logs.map((log) => <span key={log.id}>{log.message}</span>)}</div>,
}))

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/logs',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const logs: AppErrorLog[] = [
  { id: 'log-1', errorType: 'API', message: 'first', stackTrace: 'trace', context: {}, createdAt: '2026-07-01T00:00:00Z' },
  { id: 'log-2', errorType: 'AUTH', message: 'second', stackTrace: 'trace', context: {}, createdAt: '2026-07-02T00:00:00Z' },
]

const LIST = 'GET /api/admin/logs/errors' as const
const page = (items: AppErrorLog[]) => ({ items, hasMore: false })
const seed = (items: AppErrorLog[]) => ({ pages: [page(items)], pageParams: [undefined] })

describe('ErrorLogsSectionContent', () => {
  it('derives visible rows from the canonical error-log cache after deletion', async () => {
    const { requests } = mockApi({ [LIST]: page(logs) })
    const params = { from: '2026-07-01', to: '2026-07-31', size: 10 }

    const { queryClient } = renderApp(<ErrorLogsSectionContent size={10} range="custom" from={params.from} to={params.to} />)
    expect(await screen.findByText('first')).toBeInTheDocument()
    expect(requests[0].query.get('from')).toBe('2026-07-01')
    expect(requests[0].query.get('size')).toBe('10')
    expect(screen.queryByText(/총 \d+건/)).not.toBeInTheDocument()

    act(() => queryClient.setQueryData(['get', '/api/admin/logs/errors', { params: { query: params } }, 'infinite'], seed([logs[1]])))

    await waitFor(() => {
      expect(screen.queryByText('first')).not.toBeInTheDocument()
      expect(screen.getByText('second')).toBeInTheDocument()
    })
  })

  it('shows the filtered empty copy when the range is not the default', async () => {
    mockApi({ [LIST]: page([]) })

    renderApp(<ErrorLogsSectionContent size={10} range="30d" />)

    expect(await screen.findByText('조건에 맞는 오류가 없습니다.')).toBeInTheDocument()
  })
})
