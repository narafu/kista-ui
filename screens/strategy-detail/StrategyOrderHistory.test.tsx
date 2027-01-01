import { screen, waitFor, within } from '@testing-library/react'
import { renderApp as render } from '@testing/renderApp'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { StrategyOrder } from '@domains/strategy/order/model/types'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { todayKst } from '@shared/lib/format/date'
import { StrategyOrderHistory } from './StrategyOrderHistory'

// 모바일 카드와 PC 표가 함께 렌더되므로 PC 표 영역으로 한정해 조회한다
const inTable = () => within(screen.getByRole('region', { name: '주문 내역 표' }))

const ORDERS: StrategyOrder[] = [
  { id: '1', tradeDate: '2026-07-29', direction: 'BUY', orderType: 'LIMIT', quantity: 1, price: 100, status: 'PLANNED', filledQuantity: null, filledPrice: null },
  { id: '2', tradeDate: '2026-07-29', direction: 'SELL', orderType: 'LOC', quantity: 2, price: 110, status: 'PLACED', filledQuantity: null, filledPrice: null },
  { id: '3', tradeDate: '2026-07-28', direction: 'BUY', orderType: 'MOC', quantity: 3, price: 120, status: 'FILLED', filledQuantity: 3, filledPrice: 119 },
  { id: '4', tradeDate: '2026-07-28', direction: 'SELL', orderType: 'LIMIT', quantity: 4, price: 130, status: 'FAILED', filledQuantity: null, filledPrice: null },
]

const ORDERS_KEY = 'GET /api/trading-cycles/{id}/orders' as const

// 주문 내역 첫 페이지를 돌려준다. 커서가 실린 요청(더 보기)에는 빈 마지막 페이지를 준다
function serve(orders: StrategyOrder[] = ORDERS, page: { hasMore: boolean } = { hasMore: false }) {
  return mockApi({
    [ORDERS_KEY]: (req) =>
      req.query.get('cursor') ? { items: [], hasMore: false } : { items: orders, hasMore: page.hasMore, nextCursor: page.hasMore ? 'c1' : null },
  })
}

// 첫 응답 전에는 표 대신 스켈레톤을 그린다
const loaded = () => screen.findByRole('region', { name: '주문 내역 표' })
// 접수 주문이 있는지 보는 요청(size=1)은 목록 요청이 아니다
const listRequests = (requests: ApiRequest[]) => requests.filter((r) => r.query.get('size') !== '1')
const lastQuery = (requests: ApiRequest[]) => listRequests(requests).at(-1)!.query

afterEach(() => window.history.replaceState(null, '', '/')) // 필터는 주소에 남는다

// 데스크탑(hidden lg:block)/모바일(lg:hidden) 필터가 동시에 DOM에 존재하므로 첫 번째 인스턴스를 사용한다
async function selectOption(label: string, option: string) {
  const user = userEvent.setup()
  await user.click(screen.getAllByLabelText(label)[0])
  await user.click(await screen.findByRole('option', { name: option }))
}

describe('StrategyOrderHistory filters', () => {
  it('기본은 체결분이 있는 주문이라 부분 체결도 받게 hasFill을 보내고 status는 싣지 않는다', async () => {
    const { requests } = serve()
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    await waitFor(() => expect(listRequests(requests)).toHaveLength(1))
    expect(listRequests(requests)[0].path).toBe('/api/trading-cycles/strategy-1/orders')
    const query = lastQuery(requests)
    expect(query.get('hasFill')).toBe('true')
    expect(query.has('status')).toBe(false)
    expect(query.get('size')).toBe('10')
    expect(query.has('direction')).toBe(false)
    expect(query.has('orderType')).toBe(false)
  })

  it('기본 기간 프리셋(7일)은 range 코드만 싣고 from/to는 싣지 않는다', async () => {
    const { requests } = serve()
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    await waitFor(() => expect(listRequests(requests)).toHaveLength(1))
    expect(lastQuery(requests).get('range')).toBe('LAST_7_DAYS')
    expect(lastQuery(requests).has('from')).toBe(false)
    expect(lastQuery(requests).has('to')).toBe(false)
  })

  it('모바일 카드는 주문가 다음에 수량을 표시하고 표는 주문가 열이 수량 열보다 앞선다', async () => {
    serve()
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await loaded()

    const headers = inTable().getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers.indexOf('주문가')).toBe(headers.indexOf('수량') - 1)
    const labels = [...document.querySelector('dl')!.querySelectorAll('dt')]
    expect(labels.map((dt) => dt.textContent)).toEqual(['주문가', '수량', '체결가'])
    expect(labels[0].nextElementSibling).toHaveTextContent('$100.00')
  })

  it('표는 날짜 열을 두고 같은 날짜 행을 날짜 셀 하나로 묶는다', async () => {
    serve()
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await loaded()
    expect(inTable().getByRole('columnheader', { name: '날짜' })).toBeInTheDocument()
    expect(inTable().getAllByRole('rowheader')).toHaveLength(2) // 07-29, 07-28 두 날짜
  })

  it('필터 선택 시 요청 쿼리에 direction/orderType/status가 실리고 전체는 생략된다', async () => {
    const { requests } = serve()
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    await selectOption('방향', '매도')
    await selectOption('유형', 'LOC')
    await selectOption('상태', '접수')
    await waitFor(() => expect(lastQuery(requests).get('status')).toBe('PLACED'))
    expect(lastQuery(requests).get('direction')).toBe('SELL')
    expect(lastQuery(requests).get('orderType')).toBe('LOC')
    expect(lastQuery(requests).has('hasFill')).toBe(false)

    await selectOption('상태', '전체 상태')
    await waitFor(() => expect(lastQuery(requests).has('status')).toBe(false))
    expect(lastQuery(requests).has('hasFill')).toBe(false)
  }, 20000)

  it('기본 필터의 빈 결과는 주문이 아니라 체결이 없다고 말하고, 기본에서 벗어난 조건이 걸리면 전용 문구를 표시한다', async () => {
    serve([])
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    expect(await screen.findByText('해당 기간에 체결된 주문이 없습니다.')).toBeInTheDocument()
    expect(screen.queryByText('조건에 맞는 주문이 없습니다.')).not.toBeInTheDocument()

    await selectOption('방향', '매도')
    expect(await screen.findByText('조건에 맞는 주문이 없습니다.')).toBeInTheDocument()
  }, 15000)

  it('고른 필터는 주소에 남아 다시 열어도 유지되고, 기본값과 모르는 값은 남지 않거나 무시한다', async () => {
    const { requests } = serve()
    const { unmount } = render(<StrategyOrderHistory strategyId="strategy-1" />)
    await selectOption('방향', '매도')
    await selectOption('상태', '전체 상태')
    await waitFor(() => expect(window.location.search).toBe('?ordDirection=SELL&ordStatus=ALL'))
    unmount()

    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await loaded()
    expect(lastQuery(requests).get('direction')).toBe('SELL')
    expect(lastQuery(requests).has('hasFill')).toBe(false)

    await selectOption('방향', '전체 방향')
    await selectOption('상태', '체결(부분 포함)')
    await waitFor(() => expect(window.location.search).toBe(''))
  }, 20000)

  it('주소의 모르는 필터 값은 기본값으로 읽는다', async () => {
    window.history.replaceState(null, '', '?ordDirection=NOPE&ordType=NOPE&ordStatus=NOPE')
    const { requests } = serve()
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await loaded()
    const query = listRequests(requests)[0].query
    expect(query.get('hasFill')).toBe('true')
    expect(query.has('direction')).toBe(false)
    expect(query.has('orderType')).toBe(false)
  })

  describe('체결 대기 안내', () => {
    const NOTICE = '접수된 주문의 체결 결과는 장 마감 후 표시됩니다.'
    const servePlaced = (placed: StrategyOrder[]) =>
      mockApi({ [ORDERS_KEY]: (req) => ({ items: req.query.get('status') === 'PLACED' ? placed : [], hasMore: false, nextCursor: null }) })

    it('체결을 보는 조건에서 접수된 주문이 있으면 같은 방향·유형·기간으로 확인해 안내한다', async () => {
      const { requests } = servePlaced([{ ...ORDERS[1], tradeDate: todayKst() }])
      render(<StrategyOrderHistory strategyId="strategy-1" />)
      expect(await screen.findByText(NOTICE)).toBeInTheDocument()

      await selectOption('방향', '매도')
      await waitFor(() => expect(requests.some((r) => r.query.get('status') === 'PLACED' && r.query.get('direction') === 'SELL')).toBe(true))
      const placed = requests.filter((r) => r.query.get('status') === 'PLACED').at(-1)!.query
      expect([placed.get('range'), placed.get('size'), placed.has('hasFill')]).toEqual(['LAST_7_DAYS', '1', false])

      // 접수 주문이 목록에 그대로 나오는 조건에서는 안내가 필요 없다
      await selectOption('상태', '전체 상태')
      await waitFor(() => expect(screen.queryByText(NOTICE)).not.toBeInTheDocument())
    }, 20000)

    it.each([
      ['접수된 주문이 없으면', []],
      ['마감이 지났는데 접수로 남은 옛 주문뿐이면', [ORDERS[1]]],
    ])('%s 안내하지 않는다', async (_, placed) => {
      const { requests } = servePlaced(placed)
      render(<StrategyOrderHistory strategyId="strategy-1" />)
      expect(await screen.findByText('해당 기간에 체결된 주문이 없습니다.')).toBeInTheDocument()
      await waitFor(() => expect(requests.some((r) => r.query.get('status') === 'PLACED')).toBe(true))
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument()
    })
  })

  it('더 보기는 다음 페이지가 있을 때만 보이고 누르면 다음 페이지를 요청한다', async () => {
    const page = { hasMore: false }
    const { requests } = serve(ORDERS, page)
    const { unmount } = render(<StrategyOrderHistory strategyId="strategy-1" />)
    await loaded()
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    unmount()

    page.hasMore = true
    render(<StrategyOrderHistory strategyId="strategy-1" />) // 새 QueryClient라 첫 페이지를 다시 받는다
    await userEvent.setup().click(await screen.findByRole('button', { name: '더 보기' }))

    await waitFor(() => expect(lastQuery(requests).get('cursor')).toBe('c1'))
  })

  it('조회 실패는 서버 원문 없이 안내 문구와 다시 시도를 보여 준다', async () => {
    mockApi({ [ORDERS_KEY]: apiError(500, { detail: '서버 원문' }) })
    render(<StrategyOrderHistory strategyId="strategy-1" />)

    expect(await screen.findByText('주문 내역을 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    expect(screen.queryByText(/서버 원문/)).not.toBeInTheDocument()
  })

  it('조건 없는 빈 결과는 기본 7일 창이면 기간을, 전체면 내역 없음을 말한다', async () => {
    serve([])
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await selectOption('상태', '전체 상태')
    expect(await screen.findByText('해당 기간에 주문 내역이 없습니다.')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: '전체' }))
    expect(await screen.findByText('주문 내역이 없습니다.')).toBeInTheDocument()
    await selectOption('상태', '체결(부분 포함)')
    expect(await screen.findByText('체결된 주문이 없습니다.')).toBeInTheDocument()
  }, 15000)

  it('체결 0건으로 취소된 주문은 주문 수량만, 부분 체결 후 취소는 체결/주문 수량을 표시한다', async () => {
    serve([
      { id: 'c0', tradeDate: '2026-07-30', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 140, status: 'CANCELLED', filledQuantity: 0, filledPrice: null },
      { id: 'c3', tradeDate: '2026-07-30', direction: 'BUY', orderType: 'LOC', quantity: 7, price: 150, status: 'CANCELLED', filledQuantity: 3, filledPrice: 149 },
    ])
    render(<StrategyOrderHistory strategyId="strategy-1" />)
    await loaded()

    expect(inTable().queryByText('/5주')).not.toBeInTheDocument()
    expect(inTable().getByText('5주')).toBeInTheDocument()
    expect(inTable().getByText('/7주')).toBeInTheDocument()
  }, 15000)
})
