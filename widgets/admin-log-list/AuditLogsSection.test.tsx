import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { resolveRange } from '@shared/lib/date-range'
import { adminKeys, type AdminAuditLog } from '@entities/admin'
import { AuditLogsSection } from './AuditLogsSection'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/admin/logs',
  useSearchParams: () => new URLSearchParams(),
}))

const logWithPayload: AdminAuditLog = {
  id: 'log-1',
  adminId: 'admin-12345678',
  action: 'APPROVE_USER',
  targetType: 'USER',
  targetId: 'user-12345678',
  payload: { reason: 'ok' },
  createdAt: '2026-07-01T09:00:00Z',
}

const logWithoutPayload: AdminAuditLog = {
  id: 'log-2',
  adminId: 'admin-2',
  action: 'REJECT_USER',
  targetType: null,
  targetId: null,
  payload: null,
  createdAt: '2026-07-01T10:00:00Z',
}

function renderSection(items: AdminAuditLog[], props: { range?: '7d' | '30d' } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const params = { ...resolveRange(props.range ?? '7d'), size: 10 }
  queryClient.setQueryData(adminKeys.auditLogs(params), { pages: [{ items, hasMore: false }], pageParams: [undefined] })
  return render(
    <QueryClientProvider client={queryClient}>
      <AuditLogsSection size={10} range={props.range ?? '7d'} />
    </QueryClientProvider>,
  )
}

describe('AuditLogsSection', () => {
  it('shows an empty state when there are no logs', () => {
    renderSection([])

    expect(screen.getByText('관리자 로그가 없습니다.')).toBeInTheDocument()
  })

  it('shows the filtered empty copy when the range is not the default', () => {
    renderSection([], { range: '30d' })

    expect(screen.getByText('조건에 맞는 관리자 로그가 없습니다.')).toBeInTheDocument()
  })

  it('renders the payload JSON block only for logs that have a non-empty payload', () => {
    renderSection([logWithPayload, logWithoutPayload])

    expect(screen.getByText(/"reason": "ok"/)).toBeInTheDocument()
    expect(screen.getByText('APPROVE_USER')).toBeInTheDocument()
    expect(screen.getByText('REJECT_USER')).toBeInTheDocument()
  })

  it('shows the targetType label only when targetType is present', () => {
    renderSection([logWithPayload, logWithoutPayload])

    expect(screen.getByText(/^USER/)).toBeInTheDocument()
  })
})
