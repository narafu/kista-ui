import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

vi.mock('@screens/dashboard/market-holiday-calendar/WeeklyMarketCalendar', () => ({
  WeeklyMarketCalendar: () => <div data-testid="weekly-market-calendar" />,
}))

vi.mock('@domains/market/fear-greed-card/FearGreedSection', () => ({
  FearGreedSection: () => <div data-testid="fear-greed-section" />,
}))

vi.mock('@screens/dashboard/DashboardContent', () => ({
  DashboardContent: ({ marketPanels }: { marketPanels: React.ReactNode }) => <div>{marketPanels}</div>,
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
  })

  it('prefetches holidays without the auth token — public endpoint, stale AT would 401', async () => {
    getAuthTokenMock.mockResolvedValue('token-1')
    const { requests } = mockApi({ 'GET /api/market/holidays': { items: ['2026-07-03'] } })

    render(await DashboardPage())

    expect(requests).toHaveLength(1)
    expect(requests[0].query.get('year')).toMatch(/^\d{4}$/)
    expect(requests[0].query.get('month')).toMatch(/^\d{1,2}$/)
    const request = vi.mocked(fetch).mock.calls.map(([input]) => input as Request).find((r) => new URL(r.url).pathname === '/api/market/holidays')
    expect(request?.headers.get('authorization')).toBeNull()
    expect(holidayKeys()).toHaveLength(1)
  })

  it('인증된 사용자는 계좌 목록을 토큰을 붙여 prefetch해 hydrate한다', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    getAuthTokenMock.mockResolvedValue(`h.${btoa(JSON.stringify({ exp }))}.s`)
    const { requests } = mockApi({ 'GET /api/market/holidays': { items: [] }, 'GET /api/accounts': { items: [] }, 'GET /api/trading-cycles': { items: [] } })

    render(await DashboardPage())

    expect(requests.map((r) => r.path).sort()).toEqual(['/api/accounts', '/api/market/holidays', '/api/trading-cycles'])
    const accountsRequest = vi.mocked(fetch).mock.calls.map(([input]) => input as Request).find((r) => new URL(r.url).pathname === '/api/accounts')
    expect(accountsRequest?.headers.get('authorization')).toMatch(/^Bearer /)
    expect(hydrated.state?.queries.some((q) => q.queryKey[1] === '/api/accounts')).toBe(true)
  })

  it('still prefetches holidays for an unauthenticated visitor', async () => {
    getAuthTokenMock.mockResolvedValue(undefined)
    const { requests } = mockApi({ 'GET /api/market/holidays': { items: [] } })

    render(await DashboardPage())

    expect(requests).toHaveLength(1)
    expect(holidayKeys()).toHaveLength(1)
  })

  it(
    'does not crash when the server-side holiday prefetch fails — a failed prefetch is never dehydrated ' +
    '(react-query only dehydrates status:"success" queries), so the client refetches instead of hydrating an empty month for 24h',
    async () => {
      getAuthTokenMock.mockResolvedValue(undefined)
      mockApi({ 'GET /api/market/holidays': apiError(500) })

      render(await DashboardPage())

      expect(screen.getByTestId('weekly-market-calendar')).toBeInTheDocument()
      expect(screen.getByTestId('fear-greed-section')).toBeInTheDocument()
      expect(holidayKeys()).toHaveLength(0)
    },
  )
})
