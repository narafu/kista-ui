import { afterEach, describe, it, expect, vi } from 'vitest'
import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { QueryClient } from '@tanstack/react-query'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { strategy } from '@domains/strategy/model/fixtures'
import { StatsOverview } from './StatsOverview'
import type { EquityCurve, StatsSummary } from '@domains/stats/model/types'

vi.mock('recharts', async (importOriginal) => {
  const mod = await importOriginal<typeof import('recharts')>()
  return {
    ...mod,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 800, height: 300 }}>{children}</div>
    ),
  }
})

const SUMMARY: StatsSummary = {
  totalRealizedPnl: 150.5,
  totalActiveCycleCount: 1,
  totalUnrealizedPnl: -20,
  activePrincipal: 3000,
  availableCurrencies: [],
  byType: [
    {
      type: 'INFINITE',
      closedCycleCount: 3, activeCycleCount: 1,
      avgReturnRate: 0.05, avgDurationDays: 21.5,
      realizedPnl: 150.5, unrealizedPnl: -20,
    },
    {
      type: 'PRIVACY',
      closedCycleCount: 2, activeCycleCount: 0,
      avgReturnRate: 0.08, avgDurationDays: 14,
      realizedPnl: 80, unrealizedPnl: 0,
    },
  ],
}

const CURVE: EquityCurve = {
  points: [
    { date: '2026-06-01', totalAsset: 1000, principal: 1000 },
    { date: '2026-06-02', totalAsset: 1100, principal: 1000 },
  ],
}

// $api 경로 키 — 서버 prefetch가 채우는 캐시와 같은 모양([method, 템플릿 경로, init])
const SUMMARY_KEY = ['get', '/api/stats/summary', { params: { query: { currency: 'USD' } } }]
const CURVE_KEY = ['get', '/api/stats/equity-curve', { params: { query: { range: 'LAST_3_MONTHS', currency: 'USD' } } }]

// 화면이 부르는 요청 전부 — 계좌·전략 목록은 사이클 목록 필터용이다
function statsApi(handlers: ApiHandlers = {}) {
  return mockApi({
    'GET /api/stats/summary': SUMMARY,
    'GET /api/stats/equity-curve': CURVE,
    'GET /api/stats/cycles': { items: [], hasMore: false },
    'GET /api/accounts': { items: [] },
    'GET /api/trading-cycles': { items: [] },
    ...handlers,
  })
}

function renderWithClient(ui: React.ReactElement, seed?: (client: QueryClient) => void) {
  const queryClient = createQueryClient()
  seed?.(queryClient)
  return renderApp(ui, { queryClient })
}

describe('StatsOverview', () => {
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('KPI와 전략 비교 및 사이클 성과에서 전략 type name을 렌더링한다', async () => {
    const user = userEvent.setup()
    const { requests } = statsApi({
      'GET /api/stats/cycles': {
        items: [{
          cycleId: 'cycle-1',
          accountId: 'account-1',
          strategyType: 'INFINITE',
          ticker: 'SOXL',
          startDate: '2026-06-01',
          endDate: null,
          pnl: 120,
          returnRate: 0.12,
          currency: 'USD',
        }],
        hasMore: false,
      },
    })

    renderWithClient(
      <StatsOverview />,
      (client) => {
        client.setQueryData(SUMMARY_KEY, SUMMARY)
        client.setQueryData(CURVE_KEY, CURVE)
      },
    )
    expect(screen.getAllByText('실현손익').length).toBeGreaterThan(0)
    // CQ-68·CQ-70 정의 고지 — 실현은 진행 중 매도 포함, 원금은 개장 시가 기준, 수익률 희석·VR 구간, 끝난 전략 손익
    // 정의문은 숫자 아래가 아니라 라벨 옆 (i) 설명 안에 둔다
    expect(screen.getByRole('button', { name: '실현손익 설명' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '운용 원금 설명' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '실현손익 설명' }))
    expect(await screen.findByText(/^매도로 확정된 손익입니다\. 진행 중인 사이클의 매도분도 포함하고/)).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.getByText(/^수익률은 종료 사이클별 수익률의 단순평균입니다\(진행 중 매도분 제외\)\. 사이클 중 추가·인출이 분모에 들어가 추가금은 수익률을 희석하고, VR은 롤오버 주기 구간을 사이클 하나로 셉니다\./)).toBeInTheDocument()
    expect(screen.getByText(/끝난 전략은 자산에서 빠지고, 그 손익은 투입 원금에서 계속 뺍니다./)).toBeInTheDocument()
    expect(screen.queryByText('지수 대비 초과수익')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'SPY' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'QQQ' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'QLD' })).not.toBeInTheDocument()
    expect(await screen.findAllByText('SOXL')).toHaveLength(2)
    const cycleTable = within(screen.getByRole('region', { name: '사이클 성과 표' })).getByRole('table')
    expect(cycleTable.parentElement).toHaveClass('hidden', 'lg:block')
    for (const header of ['전략', '종목', '기간', '손익', '수익률']) {
      expect(within(cycleTable).getByRole('columnheader', { name: header })).toBeInTheDocument()
    }
    expect(within(cycleTable).queryByRole('columnheader', { name: '소요일' })).not.toBeInTheDocument()
    expect(within(cycleTable).getByText('INFINITE')).toBeInTheDocument()
    const activeCycleRow = within(cycleTable).getByRole('row', { name: /INFINITE SOXL/ })
    expect(activeCycleRow.textContent?.match(/진행 중/g)).toHaveLength(1)

    const strategyTable = screen.getByRole('columnheader', { name: '사이클' }).closest('table')
    expect(strategyTable).not.toBeNull()
    if (!strategyTable) throw new Error('전략 유형 비교 table을 찾을 수 없습니다')
    expect(strategyTable.parentElement).toHaveClass('hidden', 'lg:block')
    expect(within(strategyTable).getByText('INFINITE')).toBeInTheDocument()
    expect(within(strategyTable).getByText('PRIVACY')).toBeInTheDocument()

    const cycleMobile = screen.getByRole('list', { name: '사이클 성과' })
    expect(cycleMobile).toHaveClass('lg:hidden')
    for (const label of ['손익', '수익률']) {
      expect(within(cycleMobile).getByText(label)).toBeInTheDocument()
    }
    expect(within(cycleMobile).queryByText('소요일')).not.toBeInTheDocument()
    expect(within(cycleMobile).getByText('INFINITE')).toBeInTheDocument()
    const activeCycleCard = within(cycleMobile).getByRole('listitem')
    expect(activeCycleCard.textContent?.match(/진행 중/g)).toHaveLength(1)

    const strategyMobile = screen.getByRole('list', { name: '전략 유형 비교' })
    expect(strategyMobile).toHaveClass('lg:hidden')
    for (const label of ['사이클', '수익률', '소요일', '실현손익', '미실현']) {
      expect(within(strategyMobile).getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(within(strategyTable).queryByRole('columnheader', { name: '승률' })).not.toBeInTheDocument()
    expect(within(strategyMobile).queryByText('승률')).not.toBeInTheDocument()
    expect(within(strategyMobile).getByText('INFINITE')).toBeInTheDocument()
    expect(screen.queryByText('무한매수법')).not.toBeInTheDocument()

    const threeMonths = screen.getByRole('button', { name: '3개월' })
    const oneMonth = screen.getByRole('button', { name: '30일' })
    expect(threeMonths).toHaveAttribute('aria-pressed', 'true')
    expect(oneMonth).toHaveAttribute('aria-pressed', 'false')
    await user.click(oneMonth)
    expect(threeMonths).toHaveAttribute('aria-pressed', 'false')
    expect(oneMonth).toHaveAttribute('aria-pressed', 'true')

    const infiniteStrategy = screen.getByRole('button', { name: 'INFINITE' })
    const strategyFilters = infiniteStrategy.parentElement
    expect(strategyFilters).not.toBeNull()
    if (!strategyFilters) throw new Error('전략 필터 컨테이너를 찾을 수 없습니다')
    const allStrategies = within(strategyFilters).getByRole('button', { name: '전체' })
    expect(allStrategies).toHaveAttribute('aria-pressed', 'true')
    expect(infiniteStrategy).toHaveAttribute('aria-pressed', 'false')
    await user.click(infiniteStrategy)
    expect(allStrategies).toHaveAttribute('aria-pressed', 'false')
    expect(infiniteStrategy).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => {
      expect(requests.some((r) => r.path === '/api/stats/equity-curve'
        && r.query.get('range') === 'LAST_30_DAYS' && !r.query.has('from') && !r.query.has('to')
        && r.query.get('type') === 'INFINITE' && r.query.get('currency') === 'USD')).toBe(true)
      expect(requests.some((r) => r.path === '/api/stats/cycles'
        && r.query.get('type') === 'INFINITE' && r.query.get('status') === 'ACTIVE' && r.query.get('size') === '10')).toBe(true)
    })
    expect(within(strategyTable).getByText('PRIVACY')).toBeInTheDocument()
    expect(cycleTable.compareDocumentPosition(strategyTable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('데이터가 없으면 empty state를 보여준다', () => {
    statsApi()
    renderWithClient(
      <StatsOverview />,
      (client) => {
        client.setQueryData(SUMMARY_KEY, {
          totalRealizedPnl: 0, totalUnrealizedPnl: 0, activePrincipal: 0, totalActiveCycleCount: 0, byType: [],
        })
        client.setQueryData(CURVE_KEY, { points: [] })
      },
    )
    expect(screen.getByText(/아직 집계된 통계가 없습니다/)).toBeInTheDocument()
  })

  it('summary 조회 실패 시 KPI 슬롯에만 SectionError를 보여주고 전략비교 테이블은 생략한다', async () => {
    statsApi({
      'GET /api/stats/summary': apiError(500),
      'GET /api/stats/equity-curve': { points: [] },
    })

    renderWithClient(
      <StatsOverview />
    )

    await screen.findByText('통계를 불러오지 못했습니다.')
    expect(screen.getAllByText('통계를 불러오지 못했습니다.')).toHaveLength(1)
    expect(screen.queryByText('전략 유형 비교')).not.toBeInTheDocument()
  })

  it('USD가 있으면 USD로 조회하고, 통화를 바꾸면 그 통화로 다시 조회해 표시한다', async () => {
    const user = userEvent.setup()
    const { requests } = statsApi({ 'GET /api/stats/summary': { ...SUMMARY, availableCurrencies: ['KRW', 'USD'] } })

    renderWithClient(<StatsOverview />)

    const group = await screen.findByRole('group', { name: '통화' })
    await waitFor(() => expect(within(group).getByRole('button', { name: 'USD' })).toHaveAttribute('aria-pressed', 'true'))
    expect(await screen.findByText('$3,000.00')).toBeInTheDocument()
    expect(requests.some((r) => r.path === '/api/stats/summary' && r.query.get('currency') === 'USD')).toBe(true)

    await user.click(within(group).getByRole('button', { name: 'KRW' }))
    expect(await screen.findByText('3,000원')).toBeInTheDocument()
    await waitFor(() => expect(requests.some((r) => r.path === '/api/stats/summary' && r.query.get('currency') === 'KRW')).toBe(true))
  })

  it('반올림하면 0이 되는 KRW 손실은 음수 색 없이 "0원"으로 보여준다', async () => {
    statsApi({
      'GET /api/stats/summary': {
        ...SUMMARY, totalRealizedPnl: -0.22, availableCurrencies: ['KRW'],
        byType: [{ ...SUMMARY.byType[0], realizedPnl: -0.22 }],
      },
    })

    renderWithClient(<StatsOverview />)

    const zeros = await screen.findAllByText('0원')
    expect(zeros.length).toBeGreaterThanOrEqual(3) // KPI + 비교 표 + 비교 모바일 행
    for (const el of zeros) expect(el.closest('.text-neg')).toBeNull()
  })

  it('통화를 바꿔도 사이클 성과의 상태 선택이 유지된다', async () => {
    const user = userEvent.setup()
    statsApi({ 'GET /api/stats/summary': { ...SUMMARY, availableCurrencies: ['KRW', 'USD'] } })

    renderWithClient(<StatsOverview />)

    await user.click(await screen.findByRole('combobox', { name: '상태' }))
    await user.click(await screen.findByRole('option', { name: '종료' }))
    await user.click(within(await screen.findByRole('group', { name: '통화' })).getByRole('button', { name: 'KRW' }))

    expect(await screen.findByText('3,000원')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '상태' })).toHaveTextContent('종료')
  })

  it('전략 타입 선택지에 요약에 없는 모의계좌·보관 전략의 타입도 넣는다', async () => {
    statsApi({ 'GET /api/trading-cycles': { items: [strategy({ type: 'DCA' })] } })

    renderWithClient(<StatsOverview />)

    const group = await screen.findByRole('group', { name: '전략 타입' })
    // testMeta는 strategyTypes 라벨을 비워 두어 코드가 라벨로 보인다 — 전체 + 요약 2종 + 요약에 없는 DCA
    await waitFor(() => expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['전체', 'INFINITE', 'PRIVACY', 'DCA']))
  })

  it('통계가 비는 통화로 바꾸면 타입 토글과 함께 사이클 성과의 타입 필터도 풀린다', async () => {
    const user = userEvent.setup()
    const soxl = {
      cycleId: 'cycle-1', accountId: 'account-1', strategyType: 'INFINITE', ticker: 'SOXL',
      startDate: '2026-06-01', endDate: null, pnl: 120, returnRate: 0.12, currency: 'USD',
    } as const
    statsApi({
      'GET /api/stats/summary': (req) => req.query.get('currency') === 'KRW'
        ? { ...SUMMARY, byType: [], availableCurrencies: ['KRW', 'USD'] }
        : { ...SUMMARY, availableCurrencies: ['KRW', 'USD'] },
      'GET /api/stats/equity-curve': (req) => (req.query.get('currency') === 'KRW' ? { points: [] } : CURVE),
      // DCA로 거르면 빈 목록, 타입 필터가 없으면 SOXL 한 행
      'GET /api/stats/cycles': (req) => ({ items: req.query.get('type') === 'DCA' ? [] : [soxl], hasMore: false }),
      'GET /api/trading-cycles': { items: [strategy({ type: 'DCA' })] },
    })

    renderWithClient(<StatsOverview />)

    const types = await screen.findByRole('group', { name: '전략 타입' })
    await user.click(await within(types).findByRole('button', { name: 'DCA' }))
    await waitFor(() => expect(screen.queryAllByText('SOXL')).toHaveLength(0))

    await user.click(within(screen.getByRole('group', { name: '통화' })).getByRole('button', { name: 'KRW' }))

    expect(await screen.findByText(/아직 집계된 통계가 없습니다/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '전략 타입' })).not.toBeInTheDocument()
    expect((await screen.findAllByText('SOXL')).length).toBeGreaterThan(0)
  })

  it('기간·전략 타입·통화를 주소에서 읽어 조회하고, 바꾸면 주소에 남긴다', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/stats?range=LAST_1_YEAR&type=PRIVACY&currency=KRW')
    const { requests } = statsApi({
      'GET /api/stats/summary': { ...SUMMARY, availableCurrencies: ['USD', 'KRW'] },
      'GET /api/stats/equity-curve': CURVE,
    })
    renderApp(<StatsOverview />)

    await waitFor(() => expect(requests.filter((r) => r.path === '/api/stats/equity-curve').map((r) => Object.fromEntries(r.query)).at(-1))
      .toEqual({ range: 'LAST_1_YEAR', type: 'PRIVACY', currency: 'KRW' }))

    await user.click(within(await screen.findByRole('group', { name: '전략 타입' })).getByRole('button', { name: '전체' }))
    expect(new URLSearchParams(window.location.search).get('type')).toBeNull()
    expect(new URLSearchParams(window.location.search).get('range')).toBe('LAST_1_YEAR')
  })

  it('모르는 기간은 기본값으로, 목록에 없는 전략 타입은 전체로 읽는다', async () => {
    window.history.replaceState(null, '', '/stats?range=x&type=NOPE')
    const { requests } = statsApi({ 'GET /api/stats/summary': SUMMARY, 'GET /api/stats/equity-curve': CURVE })
    renderApp(<StatsOverview />)

    await waitFor(() => expect(requests.filter((r) => r.path === '/api/stats/equity-curve').map((r) => Object.fromEntries(r.query)).at(-1))
      .toEqual({ range: 'LAST_3_MONTHS', currency: 'USD' }))
  })

  it('전략 목록 조회가 실패해도 고를 수 없는 전략 타입은 전체로 읽는다', async () => {
    window.history.replaceState(null, '', '/stats?type=NOPE')
    const { requests } = statsApi({ 'GET /api/trading-cycles': apiError(400) })
    renderApp(<StatsOverview />)
    await waitFor(() => expect(requests.filter((r) => r.path === '/api/stats/equity-curve').map((r) => Object.fromEntries(r.query)).at(-1))
      .toEqual({ range: 'LAST_3_MONTHS', currency: 'USD' }))
  })
})
