import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Account } from '@entities/account'
import type { Strategy } from '@entities/strategy'
import { AccountDetailTabs } from './AccountDetailTabs'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'

const strategyListMock = vi.fn()

vi.mock('@widgets/strategy-list', () => ({
  StrategyList: (props: unknown) => {
    strategyListMock(props)
    return <div data-testid="strategy-list-stub" />
  },
}))

vi.mock('./TradesTab', () => ({
  TradesTab: ({ accountId }: { accountId: string }) => <div data-testid="trades-tab-stub">{accountId}</div>,
}))

vi.mock('@entities/meta', () => ({
  useMeta: () => ({
    labelOf: (_group: string, value: string) => value,
  }),
}))

// 전략 목록 캐시를 채워 렌더한다
function renderTabs() {
  const queryClient = createQueryClient()
  queryClient.setQueryData(
    $api.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } }).queryKey,
    { items: [strategy] },
  )
  return renderApp(<AccountDetailTabs account={account} deposit={1000} posEvalUsd={2000} />, { queryClient })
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
  cycleSeedType: 'MAX',
  initialDeposit: 1000,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: [],
  blockedActions: [],
}

describe('AccountDetailTabs', () => {
  it('shows the summary tab (account summary + trades) by default on mobile', () => {
    renderTabs()

    // 모바일 영역과 데스크탑 영역 모두 항상 렌더링되므로 계좌 요약 카드가 두 번 나타난다
    expect(screen.getAllByText('계좌 요약').length).toBeGreaterThan(0)
    expect(screen.getAllByTestId('trades-tab-stub').length).toBeGreaterThan(0)
  })

  it('switches to the strategy tab on mobile and hides the summary content', async () => {
    const user = userEvent.setup()
    renderTabs()

    await user.click(screen.getByRole('tab', { name: '전략' }))

    // 모바일 탭이 전략으로 전환되면 모바일 영역에는 계좌 요약이 더 이상 없다 (데스크탑 영역은 항상 렌더링됨)
    expect(screen.getAllByText('계좌 요약')).toHaveLength(1)
    expect(screen.getByRole('tab', { name: '전략' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: '전략' })).toContainElement(screen.getAllByTestId('strategy-list-stub')[0])
  })

  it('모바일 탭은 화살표 키로 이동하면 바로 해당 패널로 전환된다', async () => {
    const user = userEvent.setup()
    renderTabs()

    expect(screen.getByRole('tablist', { name: '계좌 상세 탭' })).toBeInTheDocument()
    await user.tab()
    expect(screen.getByRole('tab', { name: '계좌' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')

    expect(screen.getByRole('tab', { name: '전략' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: '전략' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByText('계좌 요약')).toHaveLength(1)
  })

  it('passes hydrated strategy-query data to StrategyList', () => {
    renderTabs()

    expect(strategyListMock).toHaveBeenCalledWith(
      expect.objectContaining({ accountId: 'account-1', strategies: [strategy] }),
    )
  })
})
