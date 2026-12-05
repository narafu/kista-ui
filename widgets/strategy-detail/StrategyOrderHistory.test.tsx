import { screen, within } from '@testing-library/react'
import { renderApp as render } from '@testing/renderApp'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { StrategyOrder } from '@entities/order'
import { StrategyOrderHistory } from './StrategyOrderHistory'

// 모바일 카드와 PC 표가 함께 렌더되므로 PC 표 영역으로 한정해 조회한다
const inTable = () => within(screen.getByRole('region', { name: '주문 내역 표' }))

vi.mock('@entities/meta', async () => {
  const { testMeta, testLabelOf } = await import('@entities/meta/__fixtures__/testMeta')
  return { ...(await vi.importActual<typeof import('@entities/meta')>('@entities/meta')), useMeta: () => ({ meta: testMeta, labelOf: testLabelOf }) }
})

const ORDERS: StrategyOrder[] = [
  { id: '1', tradeDate: '2026-07-29', direction: 'BUY', orderType: 'LIMIT', quantity: 1, price: 100, status: 'PLANNED', filledQuantity: null, filledPrice: null },
  { id: '2', tradeDate: '2026-07-29', direction: 'SELL', orderType: 'LOC', quantity: 2, price: 110, status: 'PLACED', filledQuantity: null, filledPrice: null },
  { id: '3', tradeDate: '2026-07-28', direction: 'BUY', orderType: 'MOC', quantity: 3, price: 120, status: 'FILLED', filledQuantity: 3, filledPrice: 119 },
  { id: '4', tradeDate: '2026-07-28', direction: 'SELL', orderType: 'LIMIT', quantity: 4, price: 130, status: 'FAILED', filledQuantity: null, filledPrice: null },
]

let currentOrders = ORDERS
let failed = false
let hasNextPage = false
const fetchNextPage = vi.fn()

const mockOrdersQuery = vi.fn((_params: Record<string, unknown>) => ({
  items: failed ? [] : currentOrders,
  isLoading: false,
  isError: failed,
  error: failed ? new Error('서버 원문') : null,
  isPlaceholderData: false,
  hasNextPage,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
  fetchNextPage,
}))

vi.mock('@entities/order', async () => {
  const actual = await vi.importActual<typeof import('@entities/order')>('@entities/order')
  return { ...actual, useStrategyOrdersQuery: (_id: string, params: Record<string, unknown>) => mockOrdersQuery(params) }
})

afterEach(() => {
  currentOrders = ORDERS
  failed = false
  hasNextPage = false
  mockOrdersQuery.mockClear()
  fetchNextPage.mockClear()
})

function mockOrders(orders: StrategyOrder[]) {
  currentOrders = orders
}

const lastParams = () => mockOrdersQuery.mock.calls.at(-1)?.[0]

// 데스크탑(hidden lg:block)/모바일(lg:hidden) 필터가 동시에 DOM에 존재하므로 첫 번째 인스턴스를 사용한다
async function selectOption(label: string, option: string) {
  const user = userEvent.setup()
  await user.click(screen.getAllByLabelText(label)[0])
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('StrategyOrderHistory filters', () => {
  it('상태 필터 기본값은 체결이라 status=FILLED를 서버에 보낸다', () => {
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    expect(lastParams()).toEqual(expect.objectContaining({ status: 'FILLED', direction: undefined, orderType: undefined, size: 10 }))
  })

  it('기본 기간 프리셋(7일)은 range 코드만 싣고 from/to는 싣지 않는다', () => {
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    expect(lastParams()).toEqual(expect.objectContaining({ range: 'LAST_7_DAYS' }))
    expect(lastParams()).not.toHaveProperty('from')
    expect(lastParams()).not.toHaveProperty('to')
  })

  it('모바일 카드는 주문가 다음에 수량을 표시하고 표는 주문가 열이 수량 열보다 앞선다', () => {
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    const headers = inTable().getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers.indexOf('주문가')).toBe(headers.indexOf('수량') - 1)
    const labels = [...document.querySelector('dl')!.querySelectorAll('dt')]
    expect(labels.map((dt) => dt.textContent)).toEqual(['주문가', '수량', '체결가'])
    expect(labels[0].nextElementSibling).toHaveTextContent('$100.00')
  })

  it('표는 날짜 열을 두고 같은 날짜 행을 날짜 셀 하나로 묶는다', () => {
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    expect(inTable().getByRole('columnheader', { name: '날짜' })).toBeInTheDocument()
    expect(inTable().getAllByRole('rowheader')).toHaveLength(2) // 07-29, 07-28 두 날짜
  })

  it('필터 선택 시 요청 쿼리에 direction/orderType/status가 실리고 전체는 생략된다', async () => {
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    await selectOption('방향', '매도')
    await selectOption('유형', 'LOC')
    await selectOption('상태', '접수')
    expect(lastParams()).toEqual(expect.objectContaining({ direction: 'SELL', orderType: 'LOC', status: 'PLACED' }))

    await selectOption('상태', '전체')
    expect(lastParams()?.status).toBeUndefined()
  }, 20000)

  it('기본 필터(체결)의 빈 결과는 기간 문구, 기본에서 벗어난 조건이 걸리면 전용 문구를 표시한다', async () => {
    mockOrders([])
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    expect(screen.getByText('해당 기간에 주문 내역이 없습니다.')).toBeInTheDocument()
    expect(screen.queryByText('조건에 맞는 주문이 없습니다.')).not.toBeInTheDocument()

    await selectOption('방향', '매도')
    expect(screen.getByText('조건에 맞는 주문이 없습니다.')).toBeInTheDocument()
  }, 15000)

  it('더 보기는 다음 페이지가 있을 때만 보이고 누르면 다음 페이지를 요청한다', async () => {
    const { rerender } = render(<StrategyOrderHistory strategyId="strategy-1" />)
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()

    hasNextPage = true
    rerender(<StrategyOrderHistory strategyId="strategy-1" />)
    await userEvent.setup().click(screen.getByRole('button', { name: '더 보기' }))

    expect(fetchNextPage).toHaveBeenCalledTimes(1)
  })

  it('조회 실패는 서버 원문 없이 안내 문구와 다시 시도를 보여 준다', () => {
    failed = true
    render(<QueryClientProvider client={new QueryClient()}><StrategyOrderHistory strategyId="strategy-1" /></QueryClientProvider>)

    expect(screen.getByText('주문 내역을 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    expect(screen.queryByText(/서버 원문/)).not.toBeInTheDocument()
  })

  it('조건 없는 빈 결과는 기본 7일 창이면 기간을, 전체면 내역 없음을 말한다', async () => {
    mockOrders([])
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await selectOption('상태', '전체')
    expect(screen.getByText('해당 기간에 주문 내역이 없습니다.')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: '전체' }))
    expect(screen.getByText('주문 내역이 없습니다.')).toBeInTheDocument()
  }, 15000)

  it('체결 0건으로 취소된 주문은 주문 수량만, 부분 체결 후 취소는 체결/주문 수량을 표시한다', async () => {
    mockOrders([
      { id: 'c0', tradeDate: '2026-07-30', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 140, status: 'CANCELLED', filledQuantity: 0, filledPrice: null },
      { id: 'c3', tradeDate: '2026-07-30', direction: 'BUY', orderType: 'LOC', quantity: 7, price: 150, status: 'CANCELLED', filledQuantity: 3, filledPrice: 149 },
    ])
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    expect(inTable().queryByText('/5주')).not.toBeInTheDocument()
    expect(inTable().getByText('5주')).toBeInTheDocument()
    expect(inTable().getByText('/7주')).toBeInTheDocument()
  }, 15000)
})
