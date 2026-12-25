import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Account } from '@domains/account/model/types'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { DashboardContent } from './DashboardContent'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element -- 테스트용 next/image mock
  default: ({ alt, ...props }: React.ComponentProps<'img'>) => <img alt={alt} {...props} />,
}))

vi.mock('@screens/dashboard/MarketChartCard', () => ({
  MarketChartCard: () => <div>market chart</div>,
}))

vi.mock('@screens/dashboard/market-holiday-calendar/WeeklyMarketCalendar', () => ({
  WeeklyMarketCalendar: () => <div data-testid="weekly-market-calendar" />,
}))

vi.mock('@domains/market/fear-greed-card/FearGreedCard', () => ({
  FearGreedCard: () => <div data-testid="fear-greed-card" />,
}))

vi.mock('@domains/account/create-account/NewAccountButton', () => ({
  NewAccountButton: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
}))

// 목록은 봉투({ items }) 그대로 캐시에 있다 — useAccountsQuery가 select로 푼다
const accountsKey = $api.queryOptions('get', '/api/accounts').queryKey
const strategiesKey = $api.queryOptions('get', '/api/trading-cycles').queryKey

const account: Account = {
  id: 'account-1',
  nickname: '캐시 계좌',
  accountNoMasked: '123-***',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'MOCK',
}

const WEEK_START = '2026-07-06'

describe('DashboardContent', () => {
  it('switches from the first-account CTA to the overview when the query cache gains an account', async () => {
    const client = createQueryClient()
    client.setQueryData(accountsKey, { items: [] })
    client.setQueryData(strategiesKey, { items: [] })

    renderApp(<DashboardContent initialWeekStartDate={WEEK_START} initialToday={WEEK_START} isAuthenticated />, { queryClient: client })
    expect(screen.getByText('첫 계좌 등록')).toBeInTheDocument()
    expect(screen.getAllByTestId('weekly-market-calendar').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('fear-greed-card').length).toBeGreaterThan(0)

    client.setQueryData(accountsKey, { items: [account] })

    await waitFor(() => {
      expect(screen.queryByText('첫 계좌 등록')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: '오늘의 주문' })).toBeInTheDocument()
    expect(screen.getAllByTestId('weekly-market-calendar').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('fear-greed-card').length).toBeGreaterThan(0)
  })

  it('renders the empty state without fetching accounts when unauthenticated', async () => {
    // 게스트가 401 → 자동로그아웃 리로드 루프에 빠지지 않는지: 계좌·전략 목록 요청이 나가지 않아야 한다
    const { requests } = mockApi({})

    const { queryClient } = renderApp(<DashboardContent initialWeekStartDate={WEEK_START} initialToday={WEEK_START} isAuthenticated={false} />)

    // 비회원은 로그인 벽으로 끝나는 계좌 등록·알림 설정 대신 서비스 소개와 로그인 링크만 본다
    expect(screen.getByRole('heading', { name: /분할매매를 증권사 API로 자동 실행/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '로그인하고 시작하기' })).toHaveAttribute('href', '/login?next=/dashboard')
    expect(screen.queryByText('첫 계좌 등록')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /알림 설정하기/ })).not.toBeInTheDocument()
    // 비회원에게는 오늘의 주문 구역도 없다
    expect(screen.queryByText('오늘의 주문')).not.toBeInTheDocument()
    // 쿼리는 비활성(idle)이고 데이터가 없다 — 요청이 늦게 나가는 게 아니라 아예 안 나간다
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    const queries = queryClient.getQueryCache().getAll()
    expect(queries.length).toBeGreaterThan(0)
    expect(queries.every((q) => q.state.fetchStatus === 'idle' && q.state.data === undefined)).toBe(true)
    expect(requests).toEqual([])
  })

  it('keeps market panels with an inline notice instead of throwing when the account query fails', async () => {
    mockApi({ 'GET /api/accounts': apiError(500, { detail: 'backend unavailable' }), 'GET /api/trading-cycles': { items: [] } })

    renderApp(<DashboardContent initialWeekStartDate={WEEK_START} initialToday={WEEK_START} isAuthenticated />)

    expect(await screen.findByText('계좌 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.getByTestId('weekly-market-calendar')).toBeInTheDocument()
    expect(screen.getByTestId('fear-greed-card')).toBeInTheDocument()
    expect(screen.queryByText('첫 계좌 등록')).not.toBeInTheDocument()
  })

  it('실패한 계좌 조회를 다시 받는 동안 화면을 골격으로 되돌리지 않는다', async () => {
    // 되돌리면 달력이 다시 마운트되며 계좌를 또 조회해, 서버가 실패하는 동안 요청이 끝없이 이어진다
    let calls = 0
    mockApi({
      'GET /api/accounts': () => (++calls === 1 ? apiError(503) : new Promise<never>(() => {})),
      'GET /api/trading-cycles': { items: [] },
    })
    const { queryClient } = renderApp(<DashboardContent initialWeekStartDate={WEEK_START} initialToday={WEEK_START} isAuthenticated />)
    const calendar = (await screen.findAllByTestId('weekly-market-calendar'))[0]

    void queryClient.refetchQueries({ queryKey: accountsKey })
    await waitFor(() => expect(calls).toBe(2))

    expect(calendar).toBeInTheDocument()
  })
})
