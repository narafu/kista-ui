import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '@domains/account/model/types'
import type { Strategy } from '@domains/strategy/model/types'
import { AccountDetailTabs } from './AccountDetailTabs'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'

vi.mock('@domains/strategy/strategy-list/StrategyList', () => ({
  StrategyList: () => <div data-testid="strategy-list-stub" />,
}))

vi.mock('./AccountSummaryCard', () => ({
  AccountSummaryCard: () => <div data-testid="summary-stub" />,
}))

vi.mock('./TradesTab', () => ({
  TradesTab: ({ accountId }: { accountId: string }) => <div data-testid="trades-tab-stub">{accountId}</div>,
}))

// 전략 목록 캐시를 채워 렌더한다
function renderTabs() {
  const queryClient = createQueryClient()
  queryClient.setQueryData(
    $api.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } }).queryKey,
    { items: [strategy] },
  )
  return renderApp(<AccountDetailTabs account={account} />, { queryClient })
}

const account: Account = {
  id: 'account-1',
  nickname: '메인 계좌',
  accountNoMasked: '123-45****',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'TOSS',
}

const strategy: Strategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'TSLA',
  cycleAutoStart: true, cycleReinvestPercent: 100,
  initialDeposit: 1000,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: [],
  blockedActions: [],
}

// 폭에 맞는 배치 하나만 남는지 본다
function stubWidth(isXl: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: isXl, addEventListener: () => {}, removeEventListener: () => {} }))
}

describe('AccountDetailTabs', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('PC는 탭 없이 요약·전략·이력을 한 번씩 그린다', () => {
    stubWidth(true)
    renderTabs()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    for (const id of ['summary-stub', 'strategy-list-stub', 'trades-tab-stub']) expect(screen.getAllByTestId(id)).toHaveLength(1)
  })

  it('모바일은 전략 탭을 먼저 열고, 계좌 탭 내용은 숨긴 채 한 번만 그린다', () => {
    stubWidth(false)
    renderTabs()
    expect(screen.getByRole('tabpanel', { name: '전략' })).toContainElement(screen.getByTestId('strategy-list-stub'))
    expect(screen.getByTestId('summary-stub')).not.toBeVisible()
    expect(screen.getByTestId('trades-tab-stub')).not.toBeVisible()
  })

  it('모바일 탭은 화살표 키로 이동하면 바로 해당 패널로 전환된다', async () => {
    stubWidth(false)
    const user = userEvent.setup()
    renderTabs()

    expect(screen.getByRole('tablist', { name: '계좌 상세 탭' })).toBeInTheDocument()
    await user.tab()
    expect(screen.getByRole('tab', { name: '전략' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('tab', { name: '계좌' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: '계좌' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('summary-stub')).toBeVisible()
    expect(screen.getByTestId('strategy-list-stub')).not.toBeVisible()
  })
})
