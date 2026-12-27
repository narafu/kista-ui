import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AdminAuditLog } from '@domains/admin/model/types'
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

function renderSection(items: AdminAuditLog[], props: { range?: '7d' | '30d' | 'all' } = {}) {
  mockApi({ 'GET /api/admin/logs/audit': { items, hasMore: false } })
  return renderApp(<AuditLogsSection range={props.range ?? '7d'} />)
}

describe('AuditLogsSection', () => {
  it('shows an empty state when there are no logs', async () => {
    renderSection([], { range: 'all' })

    expect(await screen.findByText('관리자 로그가 없습니다.')).toBeInTheDocument()
  })

  it.each(['7d', '30d'] as const)('기간이 걸려 있으면(%s) 그 기간에 없다고 알린다', async (range) => {
    renderSection([], { range })

    expect(await screen.findByText('해당 기간에 관리자 로그가 없습니다.')).toBeInTheDocument()
  })

  it('renders the payload JSON block only for logs that have a non-empty payload', async () => {
    renderSection([logWithPayload, logWithoutPayload])

    expect(await screen.findByText(/"reason": "ok"/)).toBeInTheDocument()
    expect(screen.getByText('APPROVE_USER')).toBeInTheDocument()
    expect(screen.getByText('REJECT_USER')).toBeInTheDocument()
  })

  it('shows the targetType label only when targetType is present', async () => {
    renderSection([logWithPayload, logWithoutPayload])

    expect(await screen.findByText(/^USER/)).toBeInTheDocument()
  })
})
