import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { FinancePeriodProvider } from '@domains/finance/ui/FinancePeriodProvider'
import { todayKst } from '@shared/lib/format/date'
import { FlowPageView } from './FlowPageView'

// 차트(recharts 지연 로딩)는 이 화면의 관심사가 아니다
vi.mock('@screens/finance-flow/finance-trend/FinanceTrend', () => ({ FinanceTrend: () => null }))

const today = todayKst()

function setup() {
  return mockApi({
    'GET /api/finance/categories': (req) => ({
      items: req.query.get('type') === 'EXPENSE' ? [{ id: 'cat-food', type: 'EXPENSE', name: '식비', sortOrder: 0, system: false, children: [] }] : [],
    }) as never,
    'GET /api/finance/transactions/summary': {
      total: 20000, count: 1, previousTotal: null, previousYearTotal: null, yearlyAverage: 20000, remaining: null, incomeRatio: null,
    },
    'GET /api/finance/transactions/budget-progress': {
      nodes: [{ categoryId: 'cat-food', categoryName: '식비', depth: 0, isGroup: false, budgetId: 'b1', allocated: 100000, actual: 20000, remaining: 80000, usageRatio: 0.2, children: [] }],
      unbudgeted: [],
      total: { allocated: 0, actual: 0, remaining: 0, usageRatio: 0, unbudgeted: 0 },
    },
    // 메모가 걸리면 맞는 거래가 없다
    'GET /api/finance/transactions': (req) => ({
      items: req.query.get('memo') ? [] : [{ id: 't1', categoryId: 'cat-food', transactionDate: today, amount: 20000 }],
      hasMore: false,
    }) as never,
    'GET /api/finance/monthly-closings': { items: [] } as never,
    'GET /api/finance/groups': { items: [] } as never,
  })
}

describe('FlowPageView', () => {
  it('예산 행을 누르면 남아 있던 메모 검색을 비우고 그 카테고리 내역을 보이며 포커스를 목록으로 옮긴다', async () => {
    const user = userEvent.setup()
    Element.prototype.scrollIntoView = vi.fn()
    const api = setup()
    renderApp(<FinancePeriodProvider><FlowPageView type="EXPENSE" /></FinancePeriodProvider>)

    await user.type(await screen.findByRole('searchbox', { name: '메모 검색' }), '없는 메모')
    expect(await screen.findByText('조건에 맞는 거래내역이 없습니다.')).toBeInTheDocument()

    const before = api.requests.length
    await user.click(screen.getByRole('button', { name: /식비.*내역 보기/ }))

    const table = await screen.findByRole('table', { name: '거래내역' })
    expect(screen.getByRole('searchbox', { name: '메모 검색' })).toHaveValue('')
    expect(document.activeElement).toContainElement(table)
    // 디바운스를 기다리지 않고 바로 비운 조건으로 조회한다 — 이전 메모로 한 번 더 조회하지 않는다
    await waitFor(() => expect(api.requests.length).toBeGreaterThan(before))
    const listed = api.requests.slice(before).filter((r) => r.path === '/api/finance/transactions')
    expect(listed.map((r) => [r.query.get('categoryId'), r.query.get('memo')])).toEqual([['cat-food', null]])
  })
})
