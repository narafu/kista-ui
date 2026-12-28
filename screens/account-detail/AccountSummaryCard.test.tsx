import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { Account } from '@domains/account/model/types'
import { AccountSummaryCard } from './AccountSummaryCard'

const LEDGER = 'GET /api/accounts/{accountId}/ledger-totals'
const PORTFOLIO = 'GET /api/accounts/{accountId}/portfolio'

const account: Account = {
  id: 'account-1',
  nickname: '메인 계좌',
  accountNoMasked: '123-45****',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  accountNo: '123-45678901',
  broker: 'TOSS',
}

const responses = {
  [LEDGER]: { currency: 'USD', deposit: 160, evaluation: 50 },
  [PORTFOLIO]: {
    summary: { deposit: 1000, depositKrw: 0, posEvalUsd: 2000 },
  },
} satisfies ApiHandlers

function renderCard(override: Partial<Account> = {}, handlers: ApiHandlers = {}) {
  const api = mockApi({ ...responses, ...handlers })
  renderApp(<AccountSummaryCard account={{ ...account, ...override }} />)
  return api
}

describe('AccountSummaryCard', () => {
  it('계좌번호는 가린 값으로 보이고, 보기를 누르면 전체 번호가 나온다', async () => {
    renderCard()
    expect(screen.getByText('123-45****')).toBeInTheDocument()
    expect(screen.queryByText('123-45678901')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '계좌번호 보기' }))
    expect(screen.getByText('123-45678901')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '계좌번호 숨기기' })).toBeInTheDocument()
  })

  it('전체 번호가 없으면 보기를 눌러도 가린 값을 보인다', async () => {
    renderCard({ accountNo: undefined })
    await userEvent.click(screen.getByRole('button', { name: '계좌번호 보기' }))
    expect(screen.getByText('123-45****')).toBeInTheDocument()
  })

  it('모의계좌는 증권사 잔고를 조회하지 않고 전략 합산만 보인다', async () => {
    const { requests } = renderCard({ broker: 'MOCK' })
    expect(await screen.findByText('$160.00')).toBeInTheDocument()
    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(screen.queryByText('증권사 기준')).not.toBeInTheDocument()
    expect(screen.getByText('모의계좌')).toBeInTheDocument()
    expect(requests.map((r) => r.path)).toEqual(['/api/accounts/account-1/ledger-totals'])
  })

  it('주식 계좌는 전략 합산과 증권사 잔고를 함께 보인다', async () => {
    renderCard()
    expect(await screen.findByText('$160.00')).toBeInTheDocument()
    expect(screen.getByText('$50.00')).toBeInTheDocument()
    expect(await screen.findByText('$1,000.00')).toBeInTheDocument()
    expect(screen.getByText('$2,000.00')).toBeInTheDocument()
    expect(screen.getByText('전략 기준')).toBeInTheDocument()
    expect(screen.getByText('증권사 기준')).toBeInTheDocument()
  })

  it('증권사 예수금은 달러를 크게, 원화를 그 아래 원화 그대로 보인다', async () => {
    renderCard({}, { [PORTFOLIO]: { ...responses[PORTFOLIO], summary: { ...responses[PORTFOLIO].summary, deposit: 7926.03, depositKrw: 1234567 } } })
    expect(await screen.findByText('$7,926.03')).toBeInTheDocument()
    expect(screen.getByText('1,234,567원')).toBeInTheDocument()
  })

  it('원화 예수금이 0이면 원화 줄을 두지 않는다', async () => {
    renderCard()
    expect(await screen.findByText('$1,000.00')).toBeInTheDocument()
    expect(screen.queryByText('0원')).not.toBeInTheDocument()
  })

  it('증권사가 현재가를 주지 않아 평가금이 null이면 예수금은 금액으로, 평가금은 -로 보인다', async () => {
    renderCard({}, { [PORTFOLIO]: { summary: { deposit: 1000, depositKrw: 0, posEvalUsd: null } } })
    expect(await screen.findByText('$1,000.00')).toBeInTheDocument()
    expect(screen.getByText('$160.00')).toBeInTheDocument()
    expect(screen.getAllByText('-')).toHaveLength(1)
    expect(screen.queryByText('증권사 잔고를 불러오지 못했습니다.')).not.toBeInTheDocument()
  })

  it('평가금이 null이면 -로 보인다', async () => {
    renderCard({ broker: 'MOCK' }, { [LEDGER]: { currency: 'USD', deposit: 160, evaluation: null } })
    expect(await screen.findByText('$160.00')).toBeInTheDocument()
    expect(screen.getAllByText('-')).toHaveLength(1)
  })

  it('전략 합산 조회가 실패하면 $0.00이 아니라 -와 안내를 보인다', async () => {
    renderCard({ broker: 'MOCK' }, { [LEDGER]: apiError(500) })
    expect(await screen.findByText('전략 기준 금액을 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.getAllByText('-')).toHaveLength(2)
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()
  })

  it.each([
    ['전략 기준 금액을 불러오지 못했습니다.', LEDGER, '/ledger-totals'],
    ['증권사 잔고를 불러오지 못했습니다.', PORTFOLIO, '/portfolio'],
  ] as const)('"%s"에서 다시 시도하면 그 금액만 다시 조회한다', async (message, handler, path) => {
    const { requests } = renderCard({}, { [handler]: apiError(500) })
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()
    const calls = () => requests.filter((r) => r.path.endsWith(path)).length
    const [before, total] = [calls(), requests.length]
    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(calls()).toBeGreaterThan(before))
    expect(requests.length - total).toBe(calls() - before)
  })

  it.each([
    ['EXPIRED', 'API 키 재등록 필요'],
    ['EXPIRING', 'API 키 만료 임박'],
  ] as const)('apiKeyExpiry.status가 %s면 배지를 보여준다', (status, label) => {
    renderCard({ apiKeyExpiry: { status } })
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it.each([{ status: 'OK' }, { status: 'NONE' }] as const)('apiKeyExpiry가 %j면 만료 배지가 없다', (apiKeyExpiry) => {
    renderCard({ apiKeyExpiry })
    expect(screen.queryByText(/API 키/)).not.toBeInTheDocument()
  })
})
