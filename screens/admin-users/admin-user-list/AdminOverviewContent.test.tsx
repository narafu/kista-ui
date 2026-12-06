import { act, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AdminStats } from '@domains/admin/model/types'
import { AdminOverviewContent } from './AdminOverviewContent'

vi.mock('./AdminPendingList', () => ({
  AdminPendingList: () => <div data-testid="pending-list" />,
}))

const stats: AdminStats = {
  totalUsers: 2, pendingCount: 1, activeCount: 1, rejectedCount: 0, totalAccounts: 0,
}

describe('AdminOverviewContent', () => {
  it('renders changed statistics and pending count from cache updates', async () => {
    mockApi({ 'GET /api/admin/dashboard/stats': stats })
    const { queryClient } = renderApp(<AdminOverviewContent />)
    expect(await screen.findByText('1명')).toBeInTheDocument()
    expect(screen.getAllByText('승인 대기')).toHaveLength(2) // 통계 카드(메타 라벨) + 섹션 제목

    act(() => {
      queryClient.setQueryData(['get', '/api/admin/dashboard/stats'], { ...stats, pendingCount: 0, activeCount: 2 })
    })

    await waitFor(() => {
      expect(screen.queryByText('1명')).not.toBeInTheDocument()
      const activeCard = screen.getByText('승인 완료').closest('div[class*="rounded-xl"]')
      expect(activeCard).not.toBeNull()
      expect(within(activeCard as HTMLElement).getByText('2')).toBeInTheDocument()
    })
  })
})
