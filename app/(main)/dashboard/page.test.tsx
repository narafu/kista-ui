import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { account } from '@domains/account/model/fixtures'
import { apiError, mockApi } from '@testing/mockApi'
import DashboardPage from './page'

const { getAuthTokenMock, hydrated } = vi.hoisted(() => ({
  getAuthTokenMock: vi.fn(),
  hydrated: { state: undefined as { queries: { queryKey: readonly unknown[] }[] } | undefined },
}))

vi.mock('@shared/lib/auth/token', () => ({
  getAuthToken: getAuthTokenMock,
}))

// dehydrate된 상태를 붙잡는다 — 실패한 서버 prefetch가 hydrate되지 않는지 본다
vi.mock('@shared/lib/query/HydrationBoundary', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/lib/query/HydrationBoundary')>()),
  HydrationBoundary: ({ children, state }: { children: React.ReactNode; state: typeof hydrated.state }) => {
    hydrated.state = state
    return <>{children}</>
  },
}))

vi.mock('@screens/dashboard/DashboardContent', () => ({
  DashboardContent: ({ initialWeekStartDate, isAuthenticated }: { initialWeekStartDate: string; isAuthenticated: boolean }) => (
    <div data-testid="dashboard-content" data-week-start={initialWeekStartDate} data-authenticated={String(isAuthenticated)} />
  ),
}))

vi.mock('@domains/user/logout/DashboardLogoutErrorToast', () => ({
  DashboardLogoutErrorToast: () => null,
}))

const HOLIDAYS = ['/api/market/holidays']

function holidayKeys() {
  return (hydrated.state?.queries ?? []).filter((q) => HOLIDAYS.includes(q.queryKey[1] as string))
}

describe('DashboardPage holiday prefetch', () => {
  beforeEach(() => {
    getAuthTokenMock.mockReset()
    hydrated.state = undefined
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    // 달력 3주(12-13~01-02)가 두 달에 걸치는 날
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-25T12:00:00+09:00'))
  })
  afterEach(() => { vi.useRealTimers() })

  it('prefetches holidays without the auth token — public endpoint, stale AT would 401', async () => {
    getAuthTokenMock.mockResolvedValue('token-1')
    const { requests } = mockApi({ 'GET /api/market/holidays': { items: ['2026-07-03'] } })

    render(await DashboardPage())

    expect(requests.map((r) => `${r.query.get('year')}-${r.query.get('month')}`)).toEqual(['2026-12', '2027-1'])
    const request = vi.mocked(fetch).mock.calls.map(([input]) => input as Request).find((r) => new URL(r.url).pathname === '/api/market/holidays')
    expect(request?.headers.get('authorization')).toBeNull()
    expect(holidayKeys()).toHaveLength(2)
  })

  it('인증된 사용자는 계좌 목록을 토큰을 붙여 prefetch해 hydrate한다', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    getAuthTokenMock.mockResolvedValue(`h.${btoa(JSON.stringify({ exp }))}.s`)
    const { requests } = mockApi({
      'GET /api/market/holidays': { items: [] },
      'GET /api/accounts': { items: [] },
      'GET /api/trading-cycles': { items: [] },
      'GET /api/market/session': { tradeDateKst: '2026-12-17', tradingDay: true },
    })

    render(await DashboardPage())

    // 계좌가 없으면 체결은 묻지 않는다(달력도 조회하지 않는다)
    expect([...new Set(requests.map((r) => r.path))].sort()).toEqual(['/api/accounts', '/api/market/holidays', '/api/market/session', '/api/trading-cycles'])
    const accountsRequest = vi.mocked(fetch).mock.calls.map(([input]) => input as Request).find((r) => new URL(r.url).pathname === '/api/accounts')
    expect(accountsRequest?.headers.get('authorization')).toMatch(/^Bearer /)
    expect(hydrated.state?.queries.some((q) => q.queryKey[1] === '/api/accounts')).toBe(true)
    // DCA 오늘 판정의 기준인 서버 거래일도 첫 화면부터 캐시에 있다
    expect(hydrated.state?.queries.some((q) => q.queryKey[1] === '/api/market/session')).toBe(true)
  })

  it('계좌가 있으면 달력이 그리는 3주의 체결을 미리 받는다', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    getAuthTokenMock.mockResolvedValue(`h.${btoa(JSON.stringify({ exp }))}.s`)
    const { requests } = mockApi({
      'GET /api/market/holidays': { items: [] },
      'GET /api/accounts': { items: [account({ id: 'a1' })] },
      'GET /api/trading-cycles': { items: [] },
      'GET /api/market/session': { tradeDateKst: '2026-12-25', tradingDay: false },
      'GET /api/daily-trades': { items: [], byDate: [] },
      'GET /api/accounts/{accountId}/trading-cycles/previews': {},
    })

    render(await DashboardPage())

    const trades = requests.filter((r) => r.path === '/api/daily-trades')
    expect(trades.map((r) => r.query.toString())).toEqual(['from=2026-12-13&to=2027-01-02'])
    expect(hydrated.state?.queries.some((q) => q.queryKey[1] === '/api/daily-trades')).toBe(true)
  })

  it('체결 조회가 멈춰도 상한 뒤에는 화면을 그리고, 심지 않은 체결은 클라이언트에 맡긴다', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
    const exp = Math.floor(Date.now() / 1000) + 3600
    getAuthTokenMock.mockResolvedValue(`h.${btoa(JSON.stringify({ exp }))}.s`)
    const { requests } = mockApi({
      'GET /api/market/holidays': { items: [] },
      'GET /api/accounts': { items: [account({ id: 'a1' })] },
      'GET /api/trading-cycles': { items: [] },
      'GET /api/market/session': { tradeDateKst: '2026-12-25', tradingDay: false },
      'GET /api/daily-trades': (() => new Promise(() => {})) as never,
      'GET /api/accounts/{accountId}/trading-cycles/previews': {},
    })

    const page = DashboardPage()
    // 상한 타이머가 걸리기를 기다렸다가 넘긴다(가짜 시계라 setImmediate로 양보한다)
    for (let i = 0; i < 100 && vi.getTimerCount() === 0; i++) await new Promise((resolve) => setImmediate(resolve))
    expect(requests.some((r) => r.path === '/api/daily-trades')).toBe(true)
    await vi.advanceTimersByTimeAsync(1500)
    render(await page)

    expect(screen.getByTestId('dashboard-content')).toBeInTheDocument()
    expect(hydrated.state?.queries.some((q) => q.queryKey[1] === '/api/daily-trades')).toBe(false)
    // 쓰지 않을 응답이라 조회를 멈춘다
    expect(requests.find((r) => r.path === '/api/daily-trades')?.signal?.aborted).toBe(true)
  })

  it('still prefetches holidays for an unauthenticated visitor', async () => {
    getAuthTokenMock.mockResolvedValue(undefined)
    const { requests } = mockApi({ 'GET /api/market/holidays': { items: [] } })

    render(await DashboardPage())

    expect(requests.every((r) => r.path === '/api/market/holidays')).toBe(true)
    expect(holidayKeys()).toHaveLength(2)
  })

  it(
    'does not crash when the server-side holiday prefetch fails — a failed prefetch is never dehydrated ' +
    '(react-query only dehydrates status:"success" queries), so the client refetches instead of hydrating an empty month for 24h',
    async () => {
      getAuthTokenMock.mockResolvedValue(undefined)
      mockApi({ 'GET /api/market/holidays': apiError(500) })

      render(await DashboardPage())

      expect(screen.getByTestId('dashboard-content')).toHaveAttribute('data-week-start', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
      expect(screen.getByTestId('dashboard-content')).toHaveAttribute('data-authenticated', 'false')
      expect(holidayKeys()).toHaveLength(0)
    },
  )
})
