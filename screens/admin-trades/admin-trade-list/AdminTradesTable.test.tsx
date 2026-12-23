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
  it('주식 체결은 달러 가격으로 보여준다', () => {
    renderApp(<AdminTradesTable empty="" trades={[trade]} />)
    expect(within(screen.getByRole('region', { name: '거래 내역 표' })).getByText('$87.40')).toBeInTheDocument()
  })
})
