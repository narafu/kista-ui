import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { Account } from '@entities/account'
import type { Strategy } from '@entities/strategy'
import { AccountCard } from './AccountCard'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'>) => <a href={href} {...props}>{children}</a>,
}))

vi.mock('@entities/meta', async () => {
  const { testLabelOf } = await import('@entities/meta/__fixtures__/testMeta')
  return { useMeta: () => ({
    findBroker: () => ({
      label: '토스증권',
      description: 'TOSS',
    }),
    findStrategyType: (code: string) => (code === 'INFINITE' ? { divisionCounts: [20, 40] } : { divisionCounts: [] }),
    labelOf: testLabelOf,
  }) }
})

// 전략 목록 캐시를 미리 채운다(없으면 조회가 나간다)
function renderCard(account: Account, strategies?: Strategy[]) {
  const queryClient = createQueryClient()
  if (strategies) {
    queryClient.setQueryData(
      $api.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } }).queryKey,
      { items: strategies },
    )
  }
  return renderApp(<AccountCard account={account} />, { queryClient })
}

const baseAccount: Account = {
  id: 'account-1',
  nickname: '메인 계좌',
  accountNoMasked: '123-45',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'TOSS',
}

const baseStrategy: Strategy = {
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

describe('AccountCard', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-18T00:00:00+09:00'))
  })

  afterEach(() => vi.useRealTimers())

  it.each([
    ['EXPIRED', 'API 키 재등록 필요'],
    ['EXPIRING', 'API 키 만료 임박'],
  ] as const)('apiKeyExpiry.status가 %s면 배지를 보여준다', (status, label) => {
    renderCard({ ...baseAccount, apiKeyExpiry: { status } }, [])
    expect(screen.getAllByText(label).length).toBeGreaterThan(0)
  })

  it.each([{ status: 'OK' }, { status: 'NONE' }] as const)('apiKeyExpiry가 %j면 만료 배지가 없다', (apiKeyExpiry) => {
    renderCard({ ...baseAccount, apiKeyExpiry }, [])
    expect(screen.queryByText(/API 키/)).not.toBeInTheDocument()
  })

  it('전략 목록을 받는 중이면 "불러오는 중…"이고 미등록으로 보이지 않는다', () => {
    mockApi({ 'GET /api/accounts/{accountId}/trading-cycles': (() => new Promise(() => {})) as never })
    renderCard(baseAccount)
    expect(screen.getAllByText('불러오는 중…')).toHaveLength(1)
    expect(screen.queryByText('전략 미등록')).not.toBeInTheDocument()
  })

  it('전략 조회가 실패하면 "전략 조회 실패"로 보인다', async () => {
    mockApi({ 'GET /api/accounts/{accountId}/trading-cycles': apiError(500, { detail: 'x' }) })
    renderCard(baseAccount)
    await waitFor(() => expect(screen.getAllByText('전략 조회 실패')).toHaveLength(1))
  })

  it('전략이 없으면 "전략 미등록"이다', () => {
    renderCard(baseAccount, [])
    expect(screen.getAllByText('전략 미등록')).toHaveLength(1)
  })

  it('머리는 계좌 상세, 전략 줄은 전략 상세 링크이고 링크가 중첩되지 않는다', () => {
    const { container } = renderCard(baseAccount, [baseStrategy, { ...baseStrategy, id: 'strategy-2', ticker: 'SOXL' }])

    expect(screen.getByRole('link', { name: /메인 계좌/ })).toHaveAttribute('href', '/accounts/account-1')
    expect(screen.getByTestId('account-strategy-row-strategy-1')).toHaveAttribute('href', '/accounts/account-1/strategies/strategy-1')
    expect(screen.getByTestId('account-strategy-row-strategy-2')).toHaveAttribute('href', '/accounts/account-1/strategies/strategy-2')
    expect(container.querySelector('a a')).not.toBeInTheDocument()
  })

  it('전략 줄은 운영중이 아닐 때만 상태 배지와 왼쪽 띠를 보이고, 분할 전략은 회차를 보인다', () => {
    renderCard(baseAccount, [
      { ...baseStrategy, currentRound: 12.5 },
      { ...baseStrategy, id: 'strategy-2', type: 'PRIVACY', ticker: 'SOXL', status: 'PAUSED' },
    ])

    const active = screen.getByTestId('account-strategy-row-strategy-1')
    expect(active).toHaveTextContent('TSLA')
    expect(active).toHaveTextContent('12.5회차')
    expect(active).not.toHaveTextContent('운영중')
    expect(active.querySelector('[data-testid="strategy-status-strip"]')).not.toBeInTheDocument()

    const paused = screen.getByTestId('account-strategy-row-strategy-2')
    expect(paused).toHaveTextContent('일시중지')
    expect(paused.querySelector('[data-testid="strategy-status-strip"]')).toBeInTheDocument()
  })

  it('DCA 줄은 다음 판정일을 보이고(없으면 미정) 일시중지 중에는 보이지 않는다', () => {
    const rules = [{ nextExecution: { usSessionDate: '2026-10-22', kstTradeDate: '2026-10-22' } }] as NonNullable<Strategy['dca']>['rules']
    const dca = { rules, currentHoldings: null, avgPrice: null } as Strategy['dca']
    renderCard(baseAccount, [
      { ...baseStrategy, type: 'DCA', dca },
      { ...baseStrategy, id: 'strategy-2', type: 'DCA', status: 'PAUSED', dca },
      { ...baseStrategy, id: 'strategy-3', type: 'DCA', dca: { ...dca!, rules: [] } },
    ])

    expect(screen.getByTestId('account-strategy-row-strategy-1')).toHaveTextContent(/다음 판정 .*10.*22/)
    expect(screen.getByTestId('account-strategy-row-strategy-2')).not.toHaveTextContent('다음 판정')
    expect(screen.getByTestId('account-strategy-row-strategy-3')).toHaveTextContent('다음 판정 미정')
  })
})
