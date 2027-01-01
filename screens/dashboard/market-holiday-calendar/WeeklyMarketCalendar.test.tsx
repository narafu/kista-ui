import { renderToString } from 'react-dom/server'
import { QueryClientProvider } from '@tanstack/react-query'
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import type { Schema } from '@shared/lib/api-schema'
import { account } from '@domains/account/model/fixtures'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import { calendarWindow } from './calendarWindow'
import { WeeklyMarketCalendar } from './WeeklyMarketCalendar'

type Day = Schema<'DayDto'>
const day = (date: string, ...byCurrency: Day['byCurrency']): Day => ({ date, tradeCount: byCurrency.length, byCurrency })
const krw = (over: Partial<Day['byCurrency'][number]>): Day['byCurrency'][number] => ({ currency: 'KRW', buyAmount: 0, sellAmount: 0, buyCount: 0, sellCount: 0, ...over })
const usd = (over: Partial<Day['byCurrency'][number]>) => krw({ currency: 'USD', ...over })

// 기본: 7월 1일만 휴장, 계좌 없음. 계좌 ID는 WeeklyMarketCalendar가 계좌 목록 캐시에서 직접 파생한다
function calendarApi(over: ApiHandlers = {}) {
  return mockApi({
    'GET /api/market/holidays': (req) => ({ items: req.query.get('year') === '2026' && req.query.get('month') === '7' ? ['2026-07-01'] : [] }),
    'GET /api/accounts': { items: [] },
    'GET /api/daily-trades': { items: [], byDate: [] },
    ...over,
  })
}
const withTrades = (...byDate: Day[]): ApiHandlers => ({
  'GET /api/accounts': { items: [account({ id: 'a1' })] },
  'GET /api/daily-trades': { items: [], byDate },
})

const renderCalendar = (isAuthenticated = true) =>
  renderApp(<WeeklyMarketCalendar initialWeekStartDate="2026-06-28" initialToday="2026-07-02" isAuthenticated={isAuthenticated} />)

describe('WeeklyMarketCalendar', () => {
  beforeEach(() => {
    // Date만 고정한다 — 전체 fake timers는 react-query·findBy의 대기를 멈춘다
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-07-02T12:00:00+09:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('오늘은 보는 사람의 시간대가 아니라 KST 날짜로 표시한다', async () => {
    // KST 7-02 08:00 = UTC 7-01 23:00 — 보는 사람의 날짜(7-01)가 아니라 KST(7-02)를 오늘로 칠해야 한다
    vi.setSystemTime(new Date('2026-07-02T08:00:00+09:00'))
    calendarApi()
    renderCalendar()
    await screen.findAllByText('휴장')

    expect(screen.getAllByText('2').some((node) => node.className.includes('bg-rose-500'))).toBe(true)
    expect(screen.getAllByText('1').some((node) => node.className.includes('bg-rose-500'))).toBe(false)
  })

  it('keeps only the holiday badge under the date without highlighting the whole cell', async () => {
    calendarApi()
    renderCalendar()

    // 주말 칸도 같은 단어("휴장")를 중립색으로 쓰므로 공휴일 배지(font-semibold)만 고른다
    let holidayText: HTMLElement | undefined
    await waitFor(() => {
      holidayText = screen.getAllByText('휴장').find((node) => node.className.includes('font-semibold'))
      expect(holidayText).toBeDefined()
    })
    const holidayCell = holidayText?.parentElement

    expect(holidayText).toHaveClass('text-gold')
    expect(holidayText).toHaveClass('bg-gold/10')
    expect(holidayText).toHaveClass('rounded')
    expect(holidayCell).not.toHaveClass('bg-gold/10')
  })

  it('uses a more visible today container style for dark theme contrast', async () => {
    calendarApi()
    renderCalendar()
    await screen.findAllByText('휴장')

    const todayNumber = screen.getAllByText('2').find((node) => node.className.includes('bg-rose-500'))
    const todayContainer = todayNumber?.parentElement

    expect(todayContainer).toHaveClass('bg-rose-50')
    expect(todayContainer).toHaveClass('dark:bg-rose-500/15')
    expect(todayContainer).toHaveClass('border-rose-200/70')
    expect(todayContainer).toHaveClass('dark:border-rose-400/35')
  })

  it('주말은 공휴일과 같은 "휴장"을 중립색으로 쓰고, 계좌가 없으면 체결 없음(-)을 그리지 않는다', async () => {
    calendarApi()
    renderCalendar(false)

    const labels = await screen.findAllByText('휴장')
    const weekendLabel = labels.find((node) => node.className.includes('bg-muted'))
    expect(weekendLabel).toHaveClass('text-muted-foreground')
    expect(screen.queryByText('-')).not.toBeInTheDocument()
    expect(screen.queryByText('체결 없음')).not.toBeInTheDocument()
  })

  it('다가오는 휴장일을 D-day와 함께 보인다', async () => {
    calendarApi({
      'GET /api/market/holidays': (req) => ({ items: req.query.get('month') === '7' ? ['2026-07-01', '2026-07-03'] : [] }),
    })
    renderCalendar()

    expect(await screen.findByText('다가오는 휴장일')).toBeInTheDocument()
    expect(screen.getByText('7월 3일')).toBeInTheDocument()
  })

  // 페이지가 calendarWindow로 미리 받는 키와 달력이 읽는 키가 어긋나면 그 값이 늦게 붙어 아래 내용이 밀린다
  it('첫 화면에 calendarWindow 범위만 요청한다', async () => {
    const { requests } = calendarApi(withTrades())
    renderCalendar()
    await screen.findByText('매도')

    const { from, to, months } = calendarWindow('2026-06-28')
    await waitFor(() => expect(requests.filter((r) => r.path === '/api/daily-trades').map((r) => [r.query.get('from'), r.query.get('to')])).toEqual([[from, to]]))
    expect(requests.filter((r) => r.path === '/api/market/holidays').map((r) => `${r.query.get('year')}-${r.query.get('month')}`).sort())
      .toEqual(months.map((m) => `${m.year}-${m.month}`).sort())
  })

  it('서버 렌더부터 다가오는 휴장일이 있고, 오늘은 지금 시각이 아니라 서버가 준 날짜로 센다', () => {
    const client = createQueryClient()
    for (const query of calendarWindow('2026-06-28').months) {
      client.setQueryData($api.queryOptions('get', '/api/market/holidays', { params: { query } }).queryKey, { items: query.month === 7 ? ['2026-07-03'] : [] })
    }
    const html = renderToString(
      <QueryClientProvider client={client}>
        <MetaProvider meta={testMeta}><WeeklyMarketCalendar initialWeekStartDate="2026-06-28" initialToday="2026-07-01" isAuthenticated={false} /></MetaProvider>
      </QueryClientProvider>,
    )
    expect(html).toContain('다가오는 휴장일')
    expect(html).toContain('7월 3일')
    expect(html).toContain('D-2')
  })

  it('shows a holiday-data error instead of treating every weekday as open', async () => {
    calendarApi({ 'GET /api/market/holidays': apiError(500) })
    renderCalendar()

    expect(await screen.findByText('휴장일 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.queryByText('다가오는 휴장일')).not.toBeInTheDocument()
  })

  it('derives account ids from the accounts query cache instead of a prop', async () => {
    const { requests } = calendarApi(withTrades())
    renderCalendar()

    // 실계좌가 있을 때만 매도/매수/대기 범례가 표시된다
    // (오늘 셀도 대기 배지를 표시할 수 있어 '대기'는 getAllByText로 확인)
    expect(await screen.findByText('매도')).toBeInTheDocument()
    expect(screen.getByText('매수')).toBeInTheDocument()
    expect(screen.getAllByText('대기').length).toBeGreaterThan(0)
    expect(requests.some((r) => r.path === '/api/daily-trades')).toBe(true)
  })

  it('모의계좌만 있으면 거래를 조회하지 않고, 체결 없음(-)·범례 대신 제외 안내를 보인다', async () => {
    const { requests } = calendarApi({ ...withTrades(), 'GET /api/accounts': { items: [account({ id: 'm1', broker: 'MOCK' })] } })
    renderCalendar()

    expect(await screen.findByText('모의계좌 체결은 제외합니다.')).toBeInTheDocument()
    expect(screen.queryByText('매수')).not.toBeInTheDocument()
    expect(screen.queryByText('대기')).not.toBeInTheDocument()
    expect(screen.queryByText('-')).not.toBeInTheDocument()
    expect(requests.some((r) => r.path === '/api/daily-trades')).toBe(false)
  })

  it('실계좌와 모의계좌가 함께 있으면 실계좌 거래를 보이고 모의 제외를 안내한다', async () => {
    calendarApi({
      ...withTrades(day('2026-06-30', usd({ buyAmount: 12345, buyCount: 1 }))),
      'GET /api/accounts': { items: [account({ id: 'a1' }), account({ id: 'm1', broker: 'MOCK' })] },
    })
    renderCalendar()

    expect(await screen.findByTitle('매수 $12,345.00')).toBeInTheDocument()
    expect(screen.getByText('모의계좌 체결은 제외합니다.')).toBeInTheDocument()
  })

  it('마지막 실계좌가 사라지면 캐시에 남은 거래를 그리지 않는다', async () => {
    let items = [account({ id: 'a1' }), account({ id: 'm1', broker: 'MOCK' })]
    calendarApi({
      ...withTrades(day('2026-06-30', usd({ buyAmount: 12345, buyCount: 1 }))),
      'GET /api/accounts': () => ({ items }),
    })
    const { queryClient } = renderCalendar()
    await screen.findByTitle('매수 $12,345.00')

    items = [account({ id: 'm1', broker: 'MOCK' })]
    await queryClient.invalidateQueries()

    await waitFor(() => expect(screen.queryByTitle('매수 $12,345.00')).not.toBeInTheDocument())
  })

  it('실계좌만 있으면 모의 제외 안내를 보이지 않는다', async () => {
    calendarApi(withTrades())
    renderCalendar()

    await screen.findByText('매수')
    expect(screen.queryByText('모의계좌 체결은 제외합니다.')).not.toBeInTheDocument()
  })

  it('비회원이면 계좌·체결 요청이 나가지 않는다 (게스트 401 루프 방지)', async () => {
    const { requests } = calendarApi(withTrades())
    renderCalendar(false)

    // 공개 엔드포인트(휴장일)가 끝난 뒤에도 인증 전용 요청은 없다
    await screen.findAllByText('휴장')
    expect(requests.some((r) => r.path === '/api/market/holidays')).toBe(true)
    expect(requests.filter((r) => r.path === '/api/accounts' || r.path === '/api/daily-trades')).toEqual([])
  })

  it('shows a trade-data error instead of rendering failed days as no trades', async () => {
    calendarApi({ 'GET /api/accounts': { items: [account({ id: 'a1' })] }, 'GET /api/daily-trades': apiError(500) })
    renderCalendar()

    expect(await screen.findByText('거래 내역을 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it('좁은 격자에서는 라벨과 금액을 두 줄로 쌓고 격자가 넓으면 한 줄로 쓴다', async () => {
    calendarApi(withTrades(day('2026-06-30', usd({ buyAmount: 12345, buyCount: 1 }))))
    renderCalendar()

    const badge = await screen.findByTitle('매수 $12,345.00')
    expect(badge).toHaveTextContent('매수 $12K')
    expect(badge).toHaveClass('@lg:whitespace-nowrap')
    expect(badge.querySelector('br')).toHaveClass('@lg:hidden')
  })

  it('앞뒤 주 칸도 라벨·금액 배지를 같은 규칙으로 그린다', async () => {
    calendarApi(withTrades(day('2026-06-23', usd({ sellAmount: 2700, sellCount: 1 }))))
    renderCalendar()

    const badge = await screen.findByTitle('매도 $2,700.00')
    expect(badge).toHaveTextContent('매도 $2.7K')
  })

  it('주말·휴장일 칸에도 체결 배지를 통화별로 따로 그린다', async () => {
    calendarApi(withTrades(
      // 2026-07-04(토), 2026-07-01(휴장일), 2026-06-27(앞 주 토)
      day('2026-07-04', krw({ buyAmount: 123456, buyCount: 1 })),
      day('2026-07-01', krw({ buyAmount: 50000, buyCount: 1 })),
      day('2026-06-27', krw({ sellAmount: 5000, sellCount: 1 })),
    ))
    renderCalendar()

    expect(await screen.findByTitle('매수 123,456원')).toHaveTextContent('매수 12만원')
    expect(screen.getByTitle('매수 50,000원')).toHaveTextContent('매수 5만원')
    expect(screen.getByTitle('매도 5,000원')).toHaveTextContent('매도 5천원')
  })
})
