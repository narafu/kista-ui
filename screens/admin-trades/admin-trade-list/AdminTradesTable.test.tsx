import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@testing/renderApp'
import type { AdminTrade } from '@domains/admin/model/types'
import { AdminTradesTable } from './AdminTradesTable'

const trade = {
  id: 't1', userId: 'u1', accountId: 'a1', strategyId: 's1', ownerNickname: 'tester', strategyType: 'DCA', tradeDate: '2026-10-18',
  ticker: 'UPRO', direction: 'BUY', orderType: 'LOC', quantity: 3, price: 87.4, status: 'FILLED',
} as AdminTrade

describe('AdminTradesTable', () => {
  it('통화가 없거나 모르는 값이면 달러로 보여준다', () => {
    renderApp(<AdminTradesTable empty="" trades={[{ ...trade, currency: null }, { ...trade, id: 't2', price: 10, currency: 'XXX' }]} />)
    expect(within(screen.getByRole('region', { name: '거래 내역 표' })).getByText('$87.40')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: '거래 내역 표' })).getByText('$10.00')).toBeInTheDocument()
  })
  it('주문가와 체결가를 나눠 보이고, 일부만 체결되면 체결/주문 수량을 보인다', () => {
    renderApp(<AdminTradesTable empty="" trades={[
      { ...trade, status: 'PARTIALLY_FILLED', quantity: 5, filledQuantity: 2, filledPrice: 86.1 },
      { ...trade, id: 't2', status: 'PLACED', quantity: 7, price: 80 },
    ]} />)
    const table = within(screen.getByRole('region', { name: '거래 내역 표' }))
    expect(table.getByRole('columnheader', { name: '주문가' })).toBeInTheDocument()
    expect(table.getByRole('columnheader', { name: '체결가' })).toBeInTheDocument()
    const [partial, placed] = table.getAllByRole('row').filter((row) => /UPRO/.test(row.textContent ?? ''))
    expect(partial).toHaveTextContent('$87.40')
    expect(partial).toHaveTextContent('$86.10')
    expect(partial).toHaveTextContent('2/5주')
    expect(placed).toHaveTextContent('$80.00')
    expect(within(placed).getByText('-')).toBeInTheDocument()
    expect(placed).toHaveTextContent('7주')
  })
  it('주식 체결은 달러 가격으로 보여준다', () => {
    renderApp(<AdminTradesTable empty="" trades={[trade]} />)
    expect(within(screen.getByRole('region', { name: '거래 내역 표' })).getByText('$87.40')).toBeInTheDocument()
  })
})
