import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '@testing/renderApp'
import type { Account } from '@domains/account/model/types'
import { AccountSummaryCard } from './AccountSummaryCard'

const account: Account = {
  id: 'account-1',
  nickname: '메인 계좌',
  accountNoMasked: '123-45****',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  accountNo: '123-45678901',
  broker: 'TOSS',
}

describe('AccountSummaryCard', () => {
  it('shows the masked account number by default', () => {
    renderApp(<AccountSummaryCard account={account} deposit={1000} posEvalUsd={2000} />)

    expect(screen.getByText('123-45****')).toBeInTheDocument()
    expect(screen.queryByText('123-45678901')).not.toBeInTheDocument()
  })

  it('reveals the real account number and flips the toggle label on click', async () => {
    const user = userEvent.setup()
    renderApp(<AccountSummaryCard account={account} deposit={1000} posEvalUsd={2000} />)

    await user.click(screen.getByRole('button', { name: '보기' }))

    expect(screen.getByText('123-45678901')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '숨기기' })).toBeInTheDocument()
  })

  it('falls back to the masked number when revealed but accountNo is missing', async () => {
    const user = userEvent.setup()
    renderApp(
      <AccountSummaryCard
        account={{ ...account, accountNo: undefined }}
        deposit={1000}
        posEvalUsd={2000}
      />,
    )

    await user.click(screen.getByRole('button', { name: '보기' }))

    expect(screen.getByText('123-45****')).toBeInTheDocument()
  })

  it('MOCK 계좌는 증권사 기준 없이 전략 합산만 보여준다', () => {
    renderApp(
      <AccountSummaryCard
        account={{ ...account, broker: 'MOCK' }}
        deposit={1000}
        posEvalUsd={2000}
        ledgerTotals={{ currency: 'USD', deposit: 160, evaluation: 50 }}
      />,
    )

    expect(screen.getByText('$160.00')).toBeInTheDocument()
    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(screen.queryByText('증권사 기준')).not.toBeInTheDocument()
    expect(screen.queryByText('$1,000.00')).not.toBeInTheDocument()
    expect(screen.getByText('모의계좌')).toBeInTheDocument()
  })

  it('주식 계좌는 전략 합산을 먼저, 증권사 기준을 보조로 보여준다', () => {
    renderApp(
      <AccountSummaryCard
        account={account}
        deposit={1000}
        posEvalUsd={2000}
        ledgerTotals={{ currency: 'USD', deposit: 160, evaluation: 50 }}
      />,
    )
    expect(screen.getByText('전략 기준')).toBeInTheDocument()
    expect(screen.getAllByText('예수금')).toHaveLength(2)
    expect(screen.getByText('$160.00')).toBeInTheDocument()
    expect(screen.getAllByText('평가금')).toHaveLength(2)
    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(screen.getByText('증권사 기준')).toBeInTheDocument()
    expect(screen.getByText('$1,000.00')).toBeInTheDocument()
    expect(screen.getByText('$2,000.00')).toBeInTheDocument()
  })

  it('평가금이 null이면 -로 보여준다', () => {
    renderApp(
      <AccountSummaryCard
        account={account}
        deposit={0}
        posEvalUsd={0}
        ledgerTotals={{ currency: 'USD', deposit: 160, evaluation: null }}
      />,
    )
    expect(screen.getAllByText('-')).toHaveLength(1)
  })

  it('전략 합산 조회가 실패하면 -와 함께 불러오지 못했다는 안내를 보여준다', () => {
    renderApp(<AccountSummaryCard account={account} deposit={0} posEvalUsd={0} ledgerTotalsError />)
    expect(screen.getAllByText('-')).toHaveLength(2)
    expect(screen.getByText('전략 기준 금액을 불러오지 못했습니다.')).toBeInTheDocument()
  })

  it.each([
    ['EXPIRED', 'API 키 재등록 필요'],
    ['EXPIRING', 'API 키 만료 임박'],
  ] as const)('apiKeyExpiry.status가 %s면 배지를 보여준다', (status, label) => {
    renderApp(<AccountSummaryCard account={{ ...account, apiKeyExpiry: { status } }} deposit={0} posEvalUsd={0} />)
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it.each([{ status: 'OK' }, { status: 'NONE' }] as const)('apiKeyExpiry가 %j면 만료 배지가 없다', (apiKeyExpiry) => {
    renderApp(<AccountSummaryCard account={{ ...account, apiKeyExpiry }} deposit={0} posEvalUsd={0} />)
    expect(screen.queryByText(/API 키/)).not.toBeInTheDocument()
  })

  it('증권사 잔고가 없으면 $0.00 대신 "-"를 보이고, 실패하면 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    renderApp(<AccountSummaryCard account={account} brokerTotalsError onRetryBrokerTotals={onRetry} />)

    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()
    expect(screen.getByText('증권사 잔고를 불러오지 못했습니다.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
