import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AdminTrade } from '@entities/admin'
import { AdminTradesTable } from './AdminTradesTable'

vi.mock('@entities/meta', () => ({
  useMeta: () => ({
    labelOf: (_g: string, code: string) => code,
  }),
}))

const trade = {
  id: 't1', userId: 'u1', accountId: 'a1', strategyId: 's1', ownerNickname: 'tester', strategyType: 'DCA', tradeDate: '2026-10-18',
  ticker: 'UPRO', direction: 'BUY', orderType: 'LOC', quantity: 3, price: 87.4, status: 'FILLED',
} as AdminTrade

describe('AdminTradesTable', () => {
  it('통화가 없거나 모르는 값이면 달러로 보여준다', () => {
    render(<AdminTradesTable trades={[{ ...trade, currency: null }, { ...trade, id: 't2', price: 10, currency: 'XXX' }]} />)
    expect(screen.getByText('$87.40')).toBeInTheDocument()
    expect(screen.getByText('$10.00')).toBeInTheDocument()
  })
  it('주식 체결은 달러 가격으로 보여준다', () => {
    render(<AdminTradesTable trades={[trade]} />)
    expect(screen.getByText('$87.40')).toBeInTheDocument()
  })
})
