import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { resolveRange } from '@shared/lib/date-range'
import { adminKeys } from '@entities/admin'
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

function createWrapper(queryClient: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const seed = (items: AppErrorLog[]) => ({ pages: [{ items, hasMore: false }], pageParams: [undefined] })

describe('ErrorLogsSectionContent', () => {
  it('derives visible rows from the canonical error-log cache after deletion', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const params = { from: '2026-07-01', to: '2026-07-31', size: 10 }
    queryClient.setQueryData(adminKeys.errorLogs(params), seed(logs))

    render(<ErrorLogsSectionContent size={10} range="custom" from={params.from} to={params.to} />, { wrapper: createWrapper(queryClient) })
    expect(screen.getByText('first')).toBeInTheDocument()
    expect(screen.queryByText(/총 \d+건/)).not.toBeInTheDocument()

    act(() => queryClient.setQueryData(adminKeys.errorLogs(params), seed([logs[1]])))

    await waitFor(() => {
      expect(screen.queryByText('first')).not.toBeInTheDocument()
      expect(screen.getByText('second')).toBeInTheDocument()
    })
  })

  it('shows the filtered empty copy when the range is not the default', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    queryClient.setQueryData(adminKeys.errorLogs({ ...resolveRange('30d'), size: 10 }), seed([]))

    render(<ErrorLogsSectionContent size={10} range="30d" />, { wrapper: createWrapper(queryClient) })

    expect(screen.getByText('조건에 맞는 오류가 없습니다.')).toBeInTheDocument()
  })
})
