import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AppErrorLog } from '@domains/admin/model/types'
import { ErrorLogsSectionContent } from './ErrorLogsSectionContent'

vi.mock('@domains/admin/error-log/ErrorLogsSectionClient', () => ({
  ErrorLogsSectionClient: ({ logs }: { logs: AppErrorLog[] }) => <div>{logs.map((log) => <span key={log.id}>{log.message}</span>)}</div>,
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

    const { queryClient } = renderApp(<ErrorLogsSectionContent range="custom" from={params.from} to={params.to} />)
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

  it.each([['7d', '해당 기간에 기록된 오류가 없습니다.'], ['all', '기록된 오류가 없습니다.']] as const)('빈 문구는 걸린 기간을 밝힌다(%s)', async (range, message) => {
    mockApi({ [LIST]: page([]) })

    renderApp(<ErrorLogsSectionContent range={range} />)

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})
