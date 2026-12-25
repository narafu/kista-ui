import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'
import { privacyRangeParams } from '@domains/admin/privacy/model/range'
import type { AdminPrivacyBase } from '@domains/admin/privacy/model/types'
import { AdminPrivacyBaseTable } from './AdminPrivacyBaseTable'
import { strategyTypeMeta } from '@domains/meta/__fixtures__/testMeta'

const base: AdminPrivacyBase = {
  id: 'base-1',
  releaseDate: '2026-07-02',
  ticker: 'NVDA',
  currentCycleStart: 1234.56,
  currentCycleRealizedPnl: 12.34,
  avgPrice: 98.76,
  holdings: 3,
  orders: [
    {
      id: 'order-1',
      direction: 'BUY',
      orderType: 'LOC',
      price: 100.25,
      quantity: 1,
    },
  ],
}

// 훅이 만드는 목록 키(경로 키 + 'infinite') — 첫 페이지를 시드할 때 쓴다
const listQueryKey = (query: Record<string, unknown>) => ['get', '/api/admin/privacy-trade-bases', { params: { query } }, 'infinite']

type TableProps = Parameters<typeof AdminPrivacyBaseTable>[0]
const DEFAULT_PROPS: TableProps = { range: 'all' }

const LIST = 'GET /api/admin/privacy-trade-bases' as const

// 서버가 정렬·기간을 처리하므로 받은 페이지를 그대로 보인다 — 기본 조건(range=all·size=10 고정)의 첫 페이지를 캐시에 시드한다
// 시드한 쿼리도 마운트 때 한 번 다시 받는다(useCursorInfiniteQuery가 staleTime을 undefined로 넘겨 0이 된다) — 그 요청을 받을 대역도 함께 건다
function renderTable(bases: AdminPrivacyBase[] = [base], props: Partial<TableProps> = {}, extra: Parameters<typeof mockApi>[0] = {}) {
  const api = mockApi({ [LIST]: { items: bases, hasMore: false }, ...extra })
  return { ...renderSeededTable(bases, props), ...api }
}

function renderSeededTable(bases: AdminPrivacyBase[], props: Partial<TableProps>) {
  const queryClient = createQueryClient()
  const merged = { ...DEFAULT_PROPS, ...props }
  queryClient.setQueryData(listQueryKey({ ...privacyRangeParams(merged.range), size: 10 }), { pages: [{ items: bases, hasMore: false }], pageParams: [undefined] })
  // 등록 폼의 종목 후보는 PRIVACY 전략의 지원 종목(메타)이다
  return renderApp(<AdminPrivacyBaseTable {...merged} />, { queryClient, meta: { strategyTypes: [strategyTypeMeta({ code: 'PRIVACY', availableTickers: ['SOXL'], tickerFixed: true })] } })
}

describe('AdminPrivacyBaseTable mobile UX', () => {
  it('renders a mobile card list instead of the scroll table on mobile', () => {
    renderTable()

    const mobileList = screen.getByTestId('admin-privacy-mobile-list')
    const desktopWrap = screen.getByTestId('admin-privacy-desktop-table-wrap')

    expect(mobileList).toHaveClass('lg:hidden')
    expect(desktopWrap).toHaveClass('hidden')
    expect(desktopWrap).toHaveClass('lg:block')
  })

  it('shows the important trade-base values in the mobile card', () => {
    renderTable()

    const mobileList = screen.getByTestId('admin-privacy-mobile-list')
    const metrics = within(mobileList)
      .getAllByText(/^(시작금액|실현손익|평단가|보유)$/)
      .map((node) => node.textContent)

    expect(within(mobileList).getByText('2026. 7. 2.')).toBeInTheDocument()
    expect(within(mobileList).getByRole('heading', { name: /NVDA/ })).toBeInTheDocument()
    expect(metrics).toEqual(['시작금액', '실현손익', '평단가', '보유'])
    expect(within(mobileList).getByText('시작금액')).toBeInTheDocument()
    expect(within(mobileList).getByText('$1,234.56')).toBeInTheDocument()
    expect(within(mobileList).getByText('보유')).toBeInTheDocument()
    expect(within(mobileList).getByText('3주')).toBeInTheDocument()
    expect(within(mobileList).getByText('평단가')).toBeInTheDocument()
    expect(within(mobileList).getByText('$98.76')).toBeInTheDocument()
    expect(within(mobileList).getByText('실현손익')).toBeInTheDocument()
    expect(within(mobileList).getByText('+12.34')).toBeInTheDocument()
    expect(within(mobileList).getByText('1건')).toBeInTheDocument()
  })

  it('expands the order details inside the mobile card', () => {
    renderTable()

    const mobileList = screen.getByTestId('admin-privacy-mobile-list')
    const toggle = within(mobileList).getByRole('button', { name: /NVDA.*2026\. 7\. 2\./ })

    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(within(mobileList).getByText('LOC')).toBeInTheDocument()
    expect(within(mobileList).getByText('$100.25')).toBeInTheDocument()
  })
})

describe('AdminPrivacyBaseTable desktop table', () => {
  it('keeps the desktop table min width and exposes a keyboard-scrollable region', () => {
    renderTable()

    const table = screen.getByTestId('admin-privacy-desktop-table')
    const wrap = screen.getByTestId('admin-privacy-desktop-table-wrap')

    expect(table).toHaveClass('min-w-[760px]')
    expect(wrap).toHaveAttribute('role', 'region')
    expect(wrap).toHaveAttribute('aria-label', 'P 매매표 목록')
    expect(wrap).toHaveAttribute('tabindex', '0')
    expect(within(table).getByRole('columnheader', { name: '사이클 시작금액' })).toBeInTheDocument()
  })

  it('expands a row via a real keyboard-focusable toggle button', () => {
    renderTable()

    const table = screen.getByTestId('admin-privacy-desktop-table')
    const toggle = within(table).getByRole('button', { name: '2026. 7. 2. NVDA 주문 명세' })

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle.getAttribute('aria-controls')).toBe('privacy-base-base-1-details')
    expect(document.getElementById('privacy-base-base-1-details')).not.toBeNull()
  })

  it('centers headers and cells, with numeric columns sharing width evenly', () => {
    renderTable()

    const table = screen.getByTestId('admin-privacy-desktop-table')
    const desktopTable = within(table)

    const dateHeader = desktopTable.getByRole('columnheader', { name: '발행일' })
    const tickerHeader = desktopTable.getByRole('columnheader', { name: '종목' })
    const startHeader = desktopTable.getByRole('columnheader', { name: /시작금액/ })
    const holdingsHeader = desktopTable.getByRole('columnheader', { name: '보유' })
    const avgHeader = desktopTable.getByRole('columnheader', { name: '평단가' })
    const realizedHeader = desktopTable.getByRole('columnheader', { name: '실현손익' })
    const ordersHeader = desktopTable.getByRole('columnheader', { name: '주문' })

    const dateCell = desktopTable.getByText('2026. 7. 2.').closest('td')
    const tickerCell = desktopTable.getByText('NVDA').closest('td')
    const startCell = desktopTable.getByText('$1,234.56').closest('td')
    const holdingsCell = desktopTable.getByText('3주').closest('td')
    const avgCell = desktopTable.getByText('$98.76').closest('td')
    const realizedCell = desktopTable.getByText('+12.34').closest('td')
    const ordersCell = desktopTable.getByText('1건').closest('td')

    expect(dateHeader).toHaveClass('text-center')
    expect(tickerHeader).toHaveClass('text-center')
    for (const header of [startHeader, holdingsHeader, avgHeader, realizedHeader, ordersHeader]) {
      expect(header).toHaveClass('text-center')
      expect(header).not.toHaveClass('w-px')
    }

    expect(dateCell).toHaveClass('text-center')
    expect(tickerCell).toHaveClass('text-center')
    expect(startCell).toHaveClass('text-center')
    expect(holdingsCell).toHaveClass('text-center')
    expect(avgCell).toHaveClass('text-center')
    expect(realizedCell).toHaveClass('text-center')
    expect(ordersCell).toHaveClass('text-center')
  })
})

describe('AdminPrivacyBaseTable server query', () => {
  const older: AdminPrivacyBase = { ...base, id: 'base-2', releaseDate: '2026-06-01', ticker: 'AAPL' }
  const listKey = 'GET /api/admin/privacy-trade-bases' as const

  it('기간·연초 재설정·건수를 서버 쿼리 파라미터로 보낸다', async () => {
    const { requests } = mockApi({ [listKey]: { items: [base], hasMore: false } })
    renderApp(<AdminPrivacyBaseTable range="ytd" />)
    expect(await screen.findByText('NVDA', { selector: 'td' })).toBeInTheDocument()
    expect(requests[0].path).toBe('/api/admin/privacy-trade-bases')
    expect(requests[0].query.get('sinceYearlyReset')).toBe('true')
    expect(requests[0].query.get('size')).toBe('10')
  })

  it('커스텀 기간은 from/to를 그대로 보낸다', async () => {
    const { requests } = mockApi({ [listKey]: { items: [older], hasMore: false } })
    renderApp(<AdminPrivacyBaseTable range="custom" from="2026-06-01" to="2026-06-30" />)
    await screen.findByText('AAPL', { selector: 'td' })
    expect(requests[0].query.get('from')).toBe('2026-06-01')
    expect(requests[0].query.get('to')).toBe('2026-06-30')
  })

  it('다음 페이지가 있으면 더 보기를 보인다', () => {
    mockApi({ [listKey]: { items: [base], nextCursor: 'c1', hasMore: true } })
    const queryClient = createQueryClient()
    queryClient.setQueryData(listQueryKey({ size: 10 }), { pages: [{ items: [base], nextCursor: 'c1', hasMore: true }], pageParams: [undefined] })
    renderApp(<AdminPrivacyBaseTable {...DEFAULT_PROPS} />, { queryClient })
    expect(screen.getByRole('button', { name: '더 보기' })).toBeInTheDocument()
  })
})

describe('AdminPrivacyBaseTable empty states', () => {
  it('distinguishes a range-filtered empty result from no data at all', () => {
    mockApi({ [LIST]: { items: [], hasMore: false } })
    const { unmount } = renderSeededTable([], { range: '90d' })
    expect(screen.getByText('선택한 기간에 매매표가 없습니다. 기간을 넓혀 보세요.')).toBeInTheDocument()
    unmount()

    renderSeededTable([], {})
    expect(screen.getByText('P 매매표가 없습니다. 매매표 등록 버튼으로 추가할 수 있습니다.')).toBeInTheDocument()
  })

  it('includes price and quantity in the delete confirmation', () => {
    const second = { id: 'order-2', direction: 'SELL' as const, orderType: 'MOC' as const, price: 120, quantity: null }
    renderTable([{ ...base, orders: [...base.orders, second] }])
    const table = screen.getByTestId('admin-privacy-desktop-table')
    fireEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 주문 명세' }))
    fireEvent.click(within(table).getByRole('button', { name: /\$100\.25.*삭제$/ }))
    expect(screen.getByText('2026. 7. 2. 발행 NVDA 매매표의 매수 LOC $100.25 × 1주 주문을 삭제합니다.')).toBeInTheDocument()
  })

  it('수량이 빈 매도는 잔량 전부로, 수량이 빈 매수는 "-"로 보인다', () => {
    const orders = [
      { id: 'sell', direction: 'SELL' as const, orderType: 'MOC' as const, price: 120, quantity: null },
      { id: 'buy', direction: 'BUY' as const, orderType: 'LOC' as const, price: 90, quantity: null },
    ]
    renderTable([{ ...base, orders }])
    const table = screen.getByTestId('admin-privacy-desktop-table')
    fireEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 주문 명세' }))
    const sellRow = within(table).getByRole('button', { name: '매도 MOC $120.00 × 잔량 전부 삭제' }).closest('tr')!
    expect(within(sellRow).getByText('잔량 전부')).toBeInTheDocument()
    const buyRow = within(table).getByRole('button', { name: '매수 LOC $90.00 삭제' }).closest('tr')!
    expect(within(buyRow).getByText('-')).toBeInTheDocument()
  })

  it('매도 주문 수정의 수량 칸은 비우면 잔량을 모두 판다고 알린다', () => {
    const sell = { id: 'sell', direction: 'SELL' as const, orderType: 'MOC' as const, price: 120, quantity: 2 }
    renderTable([{ ...base, orders: [...base.orders, sell] }])
    const table = screen.getByTestId('admin-privacy-desktop-table')
    fireEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 주문 명세' }))
    fireEvent.click(within(table).getByRole('button', { name: /^매도 MOC.*수정$/ }))
    expect(within(screen.getByRole('dialog')).getByLabelText('수량 (비우면 잔량 전부 매도)')).toHaveValue(2)
  })

  it('주문이 하나뿐이면 서버가 거절하므로 삭제 버튼을 끄고 이유를 알린다', () => {
    renderTable()
    const table = screen.getByTestId('admin-privacy-desktop-table')
    fireEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 주문 명세' }))
    const del = within(table).getByRole('button', { name: /삭제$/ })
    expect(del).toBeDisabled()
    expect(del).toHaveAccessibleDescription('주문이 하나뿐이면 삭제할 수 없습니다. 다른 주문을 먼저 추가하세요.')
  })
})

// 다이얼로그 제출 요청 고정 — 폼 구현이 바뀌어도 나가는 요청(method·path·body)은 같아야 한다
describe('AdminPrivacyBaseTable dialog requests', () => {
  const saved = { ...base } as never

  async function openDesktopDetails() {
    const table = screen.getByTestId('admin-privacy-desktop-table')
    await userEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 주문 명세' }))
    return table
  }

  async function pick(label: string, option: string, index = 0) {
    await userEvent.click(within(screen.getByRole('dialog')).getAllByLabelText(label)[index])
    await userEvent.click(await screen.findByRole('option', { name: option }))
  }

  const bodiesOf = (requests: { method: string; path: string; body: unknown }[], method: string) => requests.filter((r) => r.method === method)

  it('주문 추가는 POST /orders로 방향·유형·가격·수량을 보낸다', async () => {
    const { requests } = renderTable([base], {}, { 'POST /api/admin/privacy-trade-bases/{baseId}/orders': saved })
    const table = await openDesktopDetails()
    await userEvent.click(within(table).getByRole('button', { name: /주문 추가/ }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('2026. 7. 2. 발행 NVDA 매매표')
    await pick('방향', '매도')
    await pick('유형', 'MOC')
    await userEvent.type(within(dialog).getByLabelText('가격'), '50.5')
    await userEvent.type(within(dialog).getByLabelText(/^수량/), '2')
    await userEvent.click(within(dialog).getByRole('button', { name: '추가' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('주문을 추가했습니다'))
    const posts = bodiesOf(requests, 'POST')
    expect(posts).toHaveLength(1)
    expect((posts[0].path)).toBe('/api/admin/privacy-trade-bases/base-1/orders')
    expect(posts[0].body).toEqual({ direction: 'SELL', orderType: 'MOC', price: 50.5, quantity: 2 })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('주문 수정은 PATCH로 가격·수량만 보낸다', async () => {
    const { requests } = renderTable([base], {}, { 'PATCH /api/admin/privacy-trade-bases/{baseId}/orders/{orderId}': saved })
    const table = await openDesktopDetails()
    await userEvent.click(within(table).getByRole('button', { name: /\$100\.25.*수정$/ }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('2026. 7. 2. 발행 NVDA 매매표')
    expect(within(dialog).getByLabelText('가격')).toHaveValue(100.25)
    await userEvent.clear(within(dialog).getByLabelText('가격'))
    await userEvent.type(within(dialog).getByLabelText('가격'), '101.5')
    await userEvent.clear(within(dialog).getByLabelText(/^수량/))
    await userEvent.type(within(dialog).getByLabelText(/^수량/), '3')
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('주문을 수정했습니다'))
    const patches = bodiesOf(requests, 'PATCH')
    expect(patches).toHaveLength(1)
    expect((patches[0].path)).toBe('/api/admin/privacy-trade-bases/base-1/orders/order-1')
    expect(patches[0].body).toEqual({ price: 101.5, quantity: 3 })
  })

  it('기준 등록은 주문 행 둘을 숫자로 바꿔 POST한다', async () => {
    const { requests } = renderTable([base], {}, { 'POST /api/admin/privacy-trade-bases': saved })
    await userEvent.click(screen.getByRole('button', { name: /매매표 등록/ }))

    const dialog = screen.getByRole('dialog')
    // 종목은 메타 후보의 첫 종목이 기본으로 골라져 있다
    expect(within(dialog).getByLabelText('종목')).toHaveTextContent('SOXL')
    fireEvent.change(within(dialog).getByLabelText('발행일'), { target: { value: '2026-07-31' } })
    // 발행일 다음 날 세션에 적용된다(kista-api PrivacyDates.tradeDateOf)
    expect(within(dialog).getByText('2026. 8. 1. 한국 거래일에 적용됩니다. 발행일이 미국 휴장일이면 적용되지 않습니다.')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByLabelText('사이클 시작금액'), '1000')
    await userEvent.type(within(dialog).getByLabelText('평단가 (보유 0이면 비움)'), '12.5')
    await userEvent.clear(within(dialog).getByLabelText('보유'))
    await userEvent.type(within(dialog).getByLabelText('보유'), '7')
    await userEvent.type(within(dialog).getAllByLabelText('가격')[0], '10')
    await userEvent.type(within(dialog).getAllByLabelText(/^수량/)[0], '1')
    await userEvent.click(within(dialog).getByRole('button', { name: /^주문 추가$/ }))
    await userEvent.type(within(dialog).getAllByLabelText('가격')[1], '20.5')
    await pick('방향', '매도', 1)
    await userEvent.click(within(dialog).getByRole('button', { name: '등록' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('P 매매표를 등록했습니다'))
    const posts = bodiesOf(requests, 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0].path).toBe('/api/admin/privacy-trade-bases')
    expect(posts[0].body).toEqual({
        releaseDate: '2026-07-31', ticker: 'SOXL', currentCycleStart: 1000, currentCycleRealizedPnl: 0, avgPrice: 12.5, holdings: 7,
        orders: [
          { direction: 'BUY', orderType: 'LIMIT', price: 10, quantity: 1 },
          { direction: 'SELL', orderType: 'LIMIT', price: 20.5, quantity: null },
        ],
    })
  })

  it('기준 수정은 PATCH로 네 필드만 보낸다(보유 0이면 평단가를 비워 null)', async () => {
    const { requests } = renderTable([base], {}, { 'PATCH /api/admin/privacy-trade-bases/{id}': saved })
    const table = await openDesktopDetails()
    await userEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 매매표 수정' }))

    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText('사이클 시작금액')).toHaveValue(1234.56)
    await userEvent.clear(within(dialog).getByLabelText('평단가 (보유 0이면 비움)'))
    await userEvent.clear(within(dialog).getByLabelText('보유'))
    await userEvent.type(within(dialog).getByLabelText('보유'), '0')
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('P 매매표를 수정했습니다'))
    const patches = bodiesOf(requests, 'PATCH')
    expect(patches).toHaveLength(1)
    expect(patches[0].path).toBe('/api/admin/privacy-trade-bases/base-1')
    expect(patches[0].body).toEqual({ currentCycleStart: 1234.56, currentCycleRealizedPnl: 12.34, avgPrice: null, holdings: 0 })
  })

  it('평단가 0과 소수 보유는 서버로 보내지 않고 칸 아래에 알린다', async () => {
    const { requests } = renderTable([base], {}, { 'PATCH /api/admin/privacy-trade-bases/{id}': saved })
    const table = await openDesktopDetails()
    await userEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 매매표 수정' }))

    const dialog = screen.getByRole('dialog')
    await userEvent.clear(within(dialog).getByLabelText('평단가 (보유 0이면 비움)'))
    await userEvent.type(within(dialog).getByLabelText('평단가 (보유 0이면 비움)'), '0')
    await userEvent.clear(within(dialog).getByLabelText('보유'))
    await userEvent.type(within(dialog).getByLabelText('보유'), '2.5')
    fireEvent.submit(within(dialog).getByRole('button', { name: '저장' }).closest('form')!)

    expect(await within(dialog).findByText('평단가는 0보다 커야 합니다.')).toBeInTheDocument()
    expect(within(dialog).getByText('보유는 0 이상의 정수여야 합니다.')).toBeInTheDocument()
    expect(bodiesOf(requests, 'PATCH')).toHaveLength(0)
  })

  it('보유가 있는데 평단가를 비우면 서버로 보내지 않고 평단가 칸에 알린다', async () => {
    const { requests } = renderTable([base], {}, { 'PATCH /api/admin/privacy-trade-bases/{id}': saved })
    const table = await openDesktopDetails()
    await userEvent.click(within(table).getByRole('button', { name: '2026. 7. 2. NVDA 매매표 수정' }))

    const dialog = screen.getByRole('dialog')
    await userEvent.clear(within(dialog).getByLabelText('평단가 (보유 0이면 비움)'))
    await userEvent.clear(within(dialog).getByLabelText('보유'))
    await userEvent.type(within(dialog).getByLabelText('보유'), '1')
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }))

    expect(await within(dialog).findByText('보유가 있으면 평단가가 필요합니다.')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('평단가 (보유 0이면 비움)')).toBeInvalid()
    expect(bodiesOf(requests, 'PATCH')).toHaveLength(0)
  })

  it('주문 삭제를 확인하면 DELETE를 보내고 다이얼로그를 닫는다', async () => {
    const second = { id: 'order-2', direction: 'SELL' as const, orderType: 'MOC' as const, price: 120, quantity: null }
    const { requests } = renderTable([{ ...base, orders: [...base.orders, second] }], {}, { 'DELETE /api/admin/privacy-trade-bases/{baseId}/orders/{orderId}': undefined })
    const table = await openDesktopDetails()
    await userEvent.click(within(table).getByRole('button', { name: /\$100\.25.*삭제$/ }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('주문을 삭제했습니다'))
    expect(bodiesOf(requests, 'DELETE').map((r) => r.path)).toEqual(['/api/admin/privacy-trade-bases/base-1/orders/order-1'])
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})
