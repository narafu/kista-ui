import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { shiftMonth } from '@domains/finance/lib/period'
import { $api } from '@shared/api/client'
import { todayKst } from '@shared/lib/format'
import { budgetProgressQuery, flowSummaryQuery, latestTransactionQuery } from '@domains/finance/model/aggregateQueries'
import { FlowPage } from './FlowPage'

const { getAuthTokenMock, hydrated, request } = vi.hoisted(() => ({
  request: { dest: 'document' as string | null },
  getAuthTokenMock: vi.fn(),
  hydrated: { state: undefined as { queries: { queryKey: readonly unknown[] }[] } | undefined },
}))

vi.mock('@shared/lib/auth/token', () => ({ getAuthToken: getAuthTokenMock }))

vi.mock('next/headers', () => ({ headers: async () => new Headers(request.dest ? { 'sec-fetch-dest': request.dest } : {}) }))
vi.mock('./FlowPageView', () => ({ FlowPageView: ({ type }: { type: string }) => <p>{type}</p> }))

// dehydrate된 상태를 붙잡아 프리페치 키를 본다
vi.mock('@shared/lib/query/HydrationBoundary', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/lib/query/HydrationBoundary')>()),
  HydrationBoundary: ({ children, state }: { children: React.ReactNode; state: typeof hydrated.state }) => {
    hydrated.state = state
    return <>{children}</>
  },
}))

const thisMonth = todayKst().slice(0, 7)
const lastMonth = shiftMonth(thisMonth, -1)
const keys = () => (hydrated.state?.queries ?? []).map((q) => JSON.stringify(q.queryKey)).sort()
const expectedKeys = (month: string) => [
  latestTransactionQuery($api, thisMonth).queryKey,
  flowSummaryQuery($api, 'EXPENSE', { month, mode: 'monthly' }).queryKey,
  budgetProgressQuery($api, 'EXPENSE', { month, mode: 'monthly' }).queryKey,
].map((key) => JSON.stringify(key)).sort()

describe('FlowPage', () => {
  beforeEach(() => {
    getAuthTokenMock.mockReset()
    hydrated.state = undefined
    request.dest = 'document'
    vi.stubEnv('API_BASE_URL', 'http://api.test')
  })

  it.each([
    ['이번 달에 거래가 있으면 이번 달', [{ transactionDate: `${thisMonth}-01` }], thisMonth],
    ['이번 달에 거래가 없으면 최근 거래 월', [{ transactionDate: `${lastMonth}-15` }], lastMonth],
    ['거래가 하나도 없으면 이번 달', [], thisMonth],
  ])('%s의 요약·예산 대비를 화면과 같은 키로 미리 받는다', async (_, items, month) => {
    getAuthTokenMock.mockResolvedValue('token-1')
    mockApi({
      'GET /api/finance/transactions': { items, hasMore: false } as never,
      'GET /api/finance/transactions/summary': {} as never,
      'GET /api/finance/transactions/budget-progress': {} as never,
    })

    render(await FlowPage({ type: 'EXPENSE' }))

    expect(keys()).toEqual(expectedKeys(month))
  })

  it('최신 거래일을 못 받으면 어느 달인지 몰라 집계를 미리 받지 않고 화면은 그린다', async () => {
    getAuthTokenMock.mockResolvedValue('token-1')
    const { requests } = mockApi({ 'GET /api/finance/transactions': apiError(500, {}) })

    const { container } = render(await FlowPage({ type: 'EXPENSE' }))

    expect(new Set(requests.map((r) => r.path))).toEqual(new Set(['/api/finance/transactions']))
    expect(keys()).toEqual([])
    expect(container).toHaveTextContent('EXPENSE')
  })

  it('집계가 늦으면 상한까지만 기다려 그때까지 받은 것만 싣고 화면을 그린다', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      getAuthTokenMock.mockResolvedValue('token-1')
      mockApi({
        'GET /api/finance/transactions': { items: [{ transactionDate: `${thisMonth}-01` }], hasMore: false } as never,
        'GET /api/finance/transactions/summary': {} as never,
        'GET /api/finance/transactions/budget-progress': () => new Promise(() => {}) as never,
      })
      const page = FlowPage({ type: 'EXPENSE' })
      await vi.advanceTimersByTimeAsync(1500)
      const { container } = render(await page)
      expect(container).toHaveTextContent('EXPENSE')
      expect(keys()).toEqual(expectedKeys(thisMonth).filter((key) => !key.includes('budget-progress')))
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['empty', null])('앱 안에서 옮겨 온 요청(sec-fetch-dest: %s)은 기다리지 않게 미리 받지 않는다', async (dest) => {
    request.dest = dest
    getAuthTokenMock.mockResolvedValue('token-1')
    const { requests } = mockApi({})
    const { container } = render(await FlowPage({ type: 'EXPENSE' }))
    expect(requests).toHaveLength(0)
    expect(container).toHaveTextContent('EXPENSE')
  })

  it('토큰이 없으면 조회하지 않는다', async () => {
    getAuthTokenMock.mockResolvedValue(undefined)
    const { requests } = mockApi({})
    render(await FlowPage({ type: 'EXPENSE' }))
    expect(requests).toHaveLength(0)
  })
})
