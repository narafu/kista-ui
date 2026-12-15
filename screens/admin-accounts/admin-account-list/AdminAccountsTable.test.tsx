import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '@testing/renderApp'
import type { AdminAccount } from '@domains/admin/model/types'
import { AdminAccountsTable } from './AdminAccountsTable'

const account = {
  id: 'a1', userId: 'u1', ownerNickname: 'tester', nickname: '메리츠 메인', accountNoMasked: '****7801', broker: 'MERITZ',
  ledger: { currency: 'USD', deposit: 1200.5, evaluation: 300 },
  strategies: [
    {
      id: 's1', type: 'INFINITE', status: 'ACTIVE', ticker: 'SOXL', cycleSeedType: 'MAX',
      ledger: { holdings: 10, avgPrice: 28.1234, deposit: 1200.5, evaluation: 300 },
    },
  ],
} as AdminAccount

describe('AdminAccountsTable', () => {
  it('계좌 원장 합계와 전략별 보유·평단가·예수금·평가금을 보여준다', () => {
    renderApp(<AdminAccountsTable accounts={[account]} />)
    expect(screen.getByRole('columnheader', { name: '예수금' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: '평가금' })).toBeInTheDocument()
    expect(screen.getAllByText('$1,200.50')[0]).toBeInTheDocument()
    expect(screen.getByText('10주 · 평단 $28.12 · 예수금 $1,200.50 · 평가 $300.00')).toBeInTheDocument()
  })

  it('시세를 못 받아 평가금이 없으면 대시로 보여준다', () => {
    renderApp(<AdminAccountsTable accounts={[{
      ...account,
      ledger: { currency: 'USD', deposit: 50, evaluation: null },
      strategies: [{ ...account.strategies[0], ledger: { holdings: 0, avgPrice: null, deposit: 50, evaluation: null } }],
    }]} />)
    expect(screen.getByText('0주 · 평단 - · 예수금 $50.00 · 평가 -')).toBeInTheDocument()
    expect(screen.getAllByRole('cell', { name: '-' }).length).toBeGreaterThan(0)
  })

  it('원장이 없는 응답이면 전략 배지만 보여준다', () => {
    renderApp(<AdminAccountsTable accounts={[{
      ...account, ledger: null, strategies: [{ ...account.strategies[0], ledger: null }],
    }]} />)
    expect(screen.getByText('I-SOXL')).toBeInTheDocument()
    expect(screen.queryByText(/평단/)).not.toBeInTheDocument()
  })
})
