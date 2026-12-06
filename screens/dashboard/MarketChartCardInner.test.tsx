import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { MarketChartCategory } from './marketChartCategories'
import MarketChartCardInner from './MarketChartCardInner'

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillStyle: '',
    fillRect: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) })),
  } as unknown as CanvasRenderingContext2D)
})

const addSeriesMock = vi.fn((..._args: unknown[]) => ({ setData: vi.fn(), applyOptions: vi.fn(), createPriceLine: vi.fn() }))

const createChartMock = vi.fn()
const setVisibleLogicalRangeMock = vi.fn()

vi.mock('lightweight-charts', () => ({
  createChart: () => (createChartMock(), {
    addSeries: addSeriesMock,
    timeScale: () => ({ setVisibleLogicalRange: setVisibleLogicalRangeMock }),
    panes: () => [{ setHeight: vi.fn() }, { setHeight: vi.fn() }],
    applyOptions: vi.fn(),
    remove: vi.fn(),
  }),
  CandlestickSeries: {},
  LineSeries: {},
  LineStyle: { Dashed: 2 },
  ColorType: { Solid: 'solid' },
}))

const category: MarketChartCategory = {
  title: '주식형 자산',
  options: [
    { symbol: 'SPY', label: 'SPY · S&P 500', description: 'S&P 500 추종' },
    { symbol: 'QQQ', label: 'QQQ · 나스닥 100', description: '나스닥 100 추종' },
  ],
}

type CandleRow = { date: string; open: number; high: number; low: number; close: number; volume: number; rsi14?: number | null }

const oneCandle: CandleRow[] = [{ date: '2026-10-01', open: 1, high: 2, low: 1, close: 2, volume: 0 }]

// 일봉 응답({ items })을 돌려주는 대역. 호출마다 응답을 바꾸려면 handler 함수를 직접 준다
function candlesApi(items: CandleRow[] = []) {
  return mockApi({ 'GET /api/market/candles': { items } })
}

describe('MarketChartCardInner', () => {
  it('keeps the chart when a refetch fails but candles are already loaded', async () => {
    let fail = false
    mockApi({ 'GET /api/market/candles': () => (fail ? apiError(500) : { items: oneCandle }) })
    const { queryClient } = renderApp(<MarketChartCardInner category={category} />)
    await screen.findByRole('figure')
    createChartMock.mockClear()

    fail = true
    await act(async () => { await queryClient.refetchQueries() })

    expect(screen.queryByText('시장 차트를 불러오지 못했습니다.')).not.toBeInTheDocument()
    expect(createChartMock).not.toHaveBeenCalled()
  })

  it('builds the chart in the container mounted once loading finishes', async () => {
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    mockApi({ 'GET /api/market/candles': async () => { await gate; return { items: oneCandle } } })
    renderApp(<MarketChartCardInner category={category} />)
    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()
    createChartMock.mockClear()

    release()

    expect(await screen.findByRole('figure')).toBeInTheDocument()
    expect(createChartMock).toHaveBeenCalledTimes(1)
  })

  it('distinguishes loading from an empty candle response', async () => {
    candlesApi([])
    renderApp(<MarketChartCardInner category={category} />)
    expect(screen.getByRole('status', { name: '차트 불러오는 중' })).toBeInTheDocument()

    expect(await screen.findByText('표시할 시세가 없습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: '차트 불러오는 중' })).not.toBeInTheDocument()
  })

  it('queries 600 candles (up to 400 visible + MA200 lead) and selects 50 by default', async () => {
    const { requests } = candlesApi()
    renderApp(<MarketChartCardInner category={category} />)

    await waitFor(() => expect(requests).toHaveLength(1))
    expect(Object.fromEntries(requests[0].query)).toEqual({ ticker: 'SPY', count: '600' })
    expect(screen.getByRole('button', { name: '50' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('MA200')).toBeInTheDocument()
  })

  it('shows only the latest 50 candles by default and widens the range when another count is picked', async () => {
    const data = Array.from({ length: 600 }, (_, i) => ({ date: `d${i}`, open: 1, high: 2, low: 1, close: 2, volume: 0 }))
    candlesApi(data)
    setVisibleLogicalRangeMock.mockClear()
    renderApp(<MarketChartCardInner category={category} />)

    await waitFor(() => expect(setVisibleLogicalRangeMock).toHaveBeenLastCalledWith({ from: 549.5, to: 599.5 }))

    await userEvent.setup().click(screen.getByRole('button', { name: '400' }))
    expect(setVisibleLogicalRangeMock).toHaveBeenLastCalledWith({ from: 199.5, to: 599.5 })
  })

  it('shows the description label on the trigger for the initially selected option', async () => {
    candlesApi()
    renderApp(<MarketChartCardInner category={category} />)

    expect(screen.getByRole('combobox')).toHaveTextContent('SPY · S&P 500')
    await screen.findByText('표시할 시세가 없습니다.')
  })

  it('keeps querying the max candle count when a different count button is clicked', async () => {
    const { requests } = candlesApi()
    const user = userEvent.setup()
    renderApp(<MarketChartCardInner category={category} />)
    await screen.findByText('표시할 시세가 없습니다.')

    await user.click(screen.getByRole('button', { name: '50' }))

    expect(screen.getByRole('button', { name: '50' })).toHaveAttribute('aria-pressed', 'true')
    expect(requests.map((r) => `${r.query.get('ticker')}:${r.query.get('count')}`)).toEqual(['SPY:600'])
  })

  it('shows the RSI series on pane 1 by default and removes it when toggled off', async () => {
    candlesApi(oneCandle)
    addSeriesMock.mockClear()
    const user = userEvent.setup()
    renderApp(<MarketChartCardInner category={category} />)

    await waitFor(() => expect(addSeriesMock.mock.calls.some((call) => call[2] === 1)).toBe(true))
    expect(screen.getByRole('button', { name: 'RSI' })).toHaveAttribute('aria-pressed', 'true')

    addSeriesMock.mockClear()
    await user.click(screen.getByRole('button', { name: 'RSI' }))

    expect(screen.getByRole('button', { name: 'RSI' })).toHaveAttribute('aria-pressed', 'false')
    expect(addSeriesMock.mock.calls.some((call) => call[2] === 1)).toBe(false)
  })

  it('attaches a zone color to every RSI point in the overbought zone', async () => {
    // 서버 rsi14를 그대로 쓴다 — null인 앞부분은 점에서 빠진다
    const data = Array.from({ length: 20 }, (_, i) => ({ date: `d${String(i).padStart(2, '0')}`, open: 1, high: 2, low: 1, close: 1 + i, volume: 0, rsi14: i < 14 ? null : 100 }))
    candlesApi(data)
    addSeriesMock.mockClear()
    renderApp(<MarketChartCardInner category={category} />)

    await waitFor(() => expect(addSeriesMock.mock.calls.some((call) => call[2] === 1)).toBe(true))
    const rsiCall = addSeriesMock.mock.calls.findIndex((call) => call[2] === 1)
    const rsiSeries = addSeriesMock.mock.results[rsiCall].value
    const points = rsiSeries.setData.mock.calls[0][0] as { value: number; color: string }[]
    expect(points).toHaveLength(6)
    expect(points.every((p) => p.value >= 70 && p.color)).toBe(true)
  })

  it('switches the queried symbol when a different option is selected', async () => {
    const { requests } = candlesApi()
    const user = userEvent.setup()
    renderApp(<MarketChartCardInner category={category} />)

    await user.click(screen.getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'QQQ · 나스닥 100' }))

    await waitFor(() => expect(requests.at(-1)?.query.get('ticker')).toBe('QQQ'))
    expect(requests.at(-1)?.query.get('count')).toBe('600')
  })

  it('keeps the description label on the trigger after selecting an option', async () => {
    const { requests } = candlesApi()
    const user = userEvent.setup()
    renderApp(<MarketChartCardInner category={category} />)

    await user.click(screen.getByRole('combobox'))
    await user.click(await screen.findByRole('option', { name: 'QQQ · 나스닥 100' }))

    expect(screen.getByRole('combobox')).toHaveTextContent('QQQ · 나스닥 100')
    await waitFor(() => expect(requests.at(-1)?.query.get('ticker')).toBe('QQQ'))
  })

  it('shows an explicit error fallback when candle data cannot be loaded', async () => {
    mockApi({ 'GET /api/market/candles': apiError(500) })

    renderApp(<MarketChartCardInner category={category} />)

    expect(await screen.findByText('시장 차트를 불러오지 못했습니다.')).toBeInTheDocument()
  })
})
