import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { $api } from '@shared/api/client'
import { todayKst } from '@shared/lib/format/date'
import { latestTransactionQuery } from '@domains/finance/model/aggregateQueries'
import FinanceFlowLayout from './layout'

const { getAuthTokenMock, hydrated } = vi.hoisted(() => ({
  getAuthTokenMock: vi.fn(),
  hydrated: { state: undefined as { queries: { queryKey: readonly unknown[] }[] } | undefined },
}))

vi.mock('@shared/lib/auth/token', () => ({ getAuthToken: getAuthTokenMock }))

// dehydrate된 상태를 붙잡아 프리페치 키를 본다
vi.mock('@shared/lib/query/HydrationBoundary', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/lib/query/HydrationBoundary')>()),
  HydrationBoundary: ({ children, state }: { children: React.ReactNode; state: typeof hydrated.state }) => {
    hydrated.state = state
    return <>{children}</>
  },
}))

describe('finance (flow) layout', () => {
  beforeEach(() => {
    getAuthTokenMock.mockReset()
    hydrated.state = undefined
    vi.stubEnv('API_BASE_URL', 'http://api.test')
  })

  it('카테고리 3종과 자동 월 보정용 최신 거래일을 클라이언트와 같은 키로 프리페치한다', async () => {
    getAuthTokenMock.mockResolvedValue('token-1')
    mockApi({
      'GET /api/finance/categories': { items: [] },
      'GET /api/finance/transactions': { items: [], hasNext: false } as never,
    })

    render(await FinanceFlowLayout({ children: <p>탭</p> }))

    const keys = (hydrated.state?.queries ?? []).map((q) => JSON.stringify(q.queryKey))
    const expected = [
      ...(['INCOME', 'EXPENSE', 'SAVING'] as const).map((type) => $api.queryOptions('get', '/api/finance/categories', { params: { query: { type } } }).queryKey),
      latestTransactionQuery($api, todayKst().slice(0, 7)).queryKey,
    ].map((key) => JSON.stringify(key))
    expect(keys.sort()).toEqual(expected.sort())
  })

  it('토큰이 없으면 조회하지 않는다', async () => {
    getAuthTokenMock.mockResolvedValue(undefined)
    const { requests } = mockApi({})

    render(await FinanceFlowLayout({ children: <p>탭</p> }))

    expect(requests).toHaveLength(0)
  })
})
