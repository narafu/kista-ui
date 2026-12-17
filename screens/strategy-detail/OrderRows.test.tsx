import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '@testing/renderApp'
import { OrderRows } from './OrderRows'

describe('OrderRows', () => {
  const cancelOrders = [
    { id: 'order-1', ticker: 'TSLA', direction: 'SELL', orderType: 'LOC', quantity: 1, price: 250, status: 'PLANNED' },
    { id: 'order-2', ticker: 'TSLA', direction: 'SELL', orderType: 'LOC', quantity: 1, price: 255, status: 'PLACED' },
  ]

  it('shows cancel buttons for both planned and placed orders', () => {
    renderApp(<OrderRows orders={cancelOrders} cancelMutation={{ isPending: false, mutate: vi.fn() }} />)

    expect(screen.getAllByRole('button', { name: '취소' })).toHaveLength(4)
  })

  it('행 취소는 주문 내용을 확인받은 뒤에만 요청한다', async () => {
    const mutate = vi.fn()
    renderApp(<OrderRows orders={cancelOrders} cancelMutation={{ isPending: false, mutate }} />)

    await userEvent.click(within(screen.getByRole('table')).getAllByRole('button', { name: '취소' })[1])
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/TSLA 매도 1주 \(LOC \$255\.00\) 주문을 증권사에서 취소합니다/)).toBeInTheDocument()
    expect(mutate).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole('button', { name: '주문 취소' }))
    expect(mutate).toHaveBeenCalledWith({ params: { path: { orderId: 'order-2' } } }, expect.anything())
  })

  it('shows timing only for LIMIT·LIMIT_VWAP orders not submitted at open', () => {
    renderApp(
      <OrderRows
        orders={[
          { ticker: 'SOXL', direction: 'SELL', orderType: 'LIMIT', timing: 'AT_OPEN', quantity: 1, price: 30 },
          { ticker: 'SOXL', direction: 'BUY', orderType: 'LOC', timing: 'AT_CLOSE', quantity: 1, price: 28 },
          { ticker: 'SOXL', direction: 'SELL', orderType: 'LOC', timing: 'AT_CLOSE', quantity: 1, price: 31 },
          { ticker: 'SOXL', direction: 'BUY', orderType: 'LIMIT', timing: 'AT_CLOSE', quantity: 1, price: 27 },
          { ticker: 'SOXL', direction: 'SELL', orderType: 'LIMIT_VWAP', timing: 'AT_CLOSE', quantity: 1, price: 32 },
        ]}
      />,
    )

    // 모바일 리스트·PC 표 두 벌 — 마감 접수 LIMIT·LIMIT_VWAP(PRIVACY) 두 건만 표시
    expect(screen.getAllByText('장마감 30분 전 접수')).toHaveLength(4)
    expect(screen.queryByText('개장 선접수')).toBeNull()
  })

  it('모바일 카드에 유형 라벨과 "주" 수량을 표시한다', () => {
    renderApp(<OrderRows orders={[{ ticker: 'SOXL', direction: 'BUY', orderType: 'LIMIT', quantity: 12, price: 30 }]} />)
    const card = screen.getByRole('listitem')
    expect(within(card).getByText('LIMIT')).toBeInTheDocument()
    expect(within(card).getByText('12주')).toBeInTheDocument()
    expect(within(card).getByText('SOXL')).toBeInTheDocument()
  })

  it('shows "-" instead of $0.00 for market orders (MOC·MOO)', () => {
    renderApp(
      <OrderRows
        orders={[
          { ticker: 'TQQQ', direction: 'SELL', orderType: 'MOC', quantity: 1, price: 0 },
          { ticker: 'TQQQ', direction: 'BUY', orderType: 'MOO', quantity: 1, price: 0 },
          { ticker: 'TQQQ', direction: 'BUY', orderType: 'LOC', quantity: 1, price: 50 },
        ]}
      />,
    )

    // 모바일 리스트·PC 표 두 벌
    expect(screen.queryByText('$0.00')).toBeNull()
    expect(screen.getAllByText('-')).toHaveLength(4)
    expect(screen.getAllByText('$50.00')).toHaveLength(2)
  })

  it('sorts by price when the header is clicked, keeping other rows intact', async () => {
    renderApp(
      <OrderRows
        orders={[
          { id: 'a', ticker: 'AAA', direction: 'BUY', orderType: 'LOC', quantity: 1, price: 10 },
          { id: 'b', ticker: 'BBB', direction: 'BUY', orderType: 'LOC', quantity: 1, price: 30 },
          { id: 'c', ticker: 'CCC', direction: 'BUY', orderType: 'LOC', quantity: 1, price: 20 },
        ]}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: '주문가' })) // desc로 시작
    const tickers = () => within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => r.children[2].textContent)
    expect(tickers()).toEqual(['BBB', 'CCC', 'AAA'])
  })

  it('모바일 정렬 컨트롤은 세 건 이상일 때만 보인다', () => {
    const order = (price: number) => ({ ticker: 'SOXL', direction: 'BUY' as const, orderType: 'LOC' as const, quantity: 1, price })
    const { rerender } = renderApp(<OrderRows orders={[order(1), order(2)]} />)
    expect(screen.queryByRole('combobox', { name: '정렬 기준' })).toBeNull()

    rerender(<OrderRows orders={[order(1), order(2), order(3)]} />)
    expect(screen.getByRole('combobox', { name: '정렬 기준' })).toBeInTheDocument()
  })
})
