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
    expect(screen.getAllByText('불러오는 중…')).toHaveLength(2)
    expect(screen.queryByText('전략 미등록')).not.toBeInTheDocument()
  })

  it('전략 조회가 실패하면 "전략 조회 실패"로 보인다', async () => {
    mockApi({ 'GET /api/accounts/{accountId}/trading-cycles': apiError(500, { detail: 'x' }) })
    renderCard(baseAccount)
    await waitFor(() => expect(screen.getAllByText('전략 조회 실패')).toHaveLength(2))
  })

  it('전략이 없으면 "전략 미등록"이다', () => {
    renderCard(baseAccount, [])
    expect(screen.getAllByText('전략 미등록')).toHaveLength(2)
  })

  it('hides the left accent strip when all strategies are active', () => {
    const strategies: Strategy[] = [baseStrategy]
    const { container } = renderCard(baseAccount, strategies)

    expect(container.querySelector('[data-testid="account-status-accent"]')).not.toBeInTheDocument()
    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument()
  })

  it('uses the muted accent when strategy statuses are mixed', () => {
    const strategies: Strategy[] = [baseStrategy, { ...baseStrategy, id: 'strategy-2', status: 'PAUSED' }]
    const { container } = renderCard(baseAccount, strategies)

    const accent = container.querySelector('[data-testid="account-status-accent"]')

    expect(accent).toHaveStyle({ background: 'var(--muted-foreground)' })
    expect(screen.queryByText('ACTIVE 1개')).not.toBeInTheDocument()
  })

  it('renders compact strategy badges with status-colored border and text', () => {
    const strategies: Strategy[] = [
      { ...baseStrategy, id: 'strategy-1', type: 'PRIVACY', ticker: 'SOXL', status: 'PAUSED' },
      { ...baseStrategy, id: 'strategy-2', type: 'INFINITE', ticker: 'MAGX', status: 'ACTIVE' },
    ]
    const { container } = renderCard(baseAccount, strategies)

    expect(screen.getAllByText('P-SOXL · 일시중지')).toHaveLength(2)
    expect(screen.getAllByText('I-MAGX')).toHaveLength(2)
    expect(screen.queryByText('전략 2개')).not.toBeInTheDocument()

    const pausedBadge = container.querySelector('[data-testid="strategy-badge-strategy-1-mobile"]')

    expect(pausedBadge).toHaveAttribute('style', expect.stringContaining('border-color: var(--muted-foreground);'))
    expect(pausedBadge).toHaveAttribute('style', expect.stringContaining('color: var(--muted-foreground);'))
  })

  it('top-aligns wrapped mobile strategy badges so multiple rows do not collapse toward the center', () => {
    const strategies: Strategy[] = [
      { ...baseStrategy, id: 'strategy-1', type: 'PRIVACY', ticker: 'SOXL' },
      { ...baseStrategy, id: 'strategy-2', type: 'INFINITE', ticker: 'MAGX' },
      { ...baseStrategy, id: 'strategy-3', type: 'PRIVACY', ticker: 'TSLL' },
    ]
    renderCard(baseAccount, strategies)

    const mobileMainRow = screen.getAllByText('메인 계좌')[0]?.parentElement
    const strategyBadgeGroup = mobileMainRow?.children[1]

    expect(mobileMainRow).toHaveClass('items-start')
    expect(strategyBadgeGroup).toHaveClass('items-start')
    expect(strategyBadgeGroup).toHaveClass('content-start')
  })

  it('uses fixed-height desktop strategy rows without the initial deposit amount', () => {
    const strategies: Strategy[] = [
      { ...baseStrategy, id: 'strategy-1', type: 'INFINITE', ticker: 'MAGX', initialDeposit: 2103 },
      { ...baseStrategy, id: 'strategy-2', type: 'PRIVACY', ticker: 'SOXL', initialDeposit: 6989 },
    ]
    renderCard(baseAccount, strategies)

    const desktopBadge = screen.getByTestId('strategy-badge-strategy-1-desktop')
    const desktopRow = desktopBadge.closest('li')

    expect(desktopRow).toHaveClass('flex')
    expect(desktopRow).toHaveClass('items-center')
    expect(desktopRow).toHaveClass('py-3')
    expect(desktopBadge).toHaveClass('leading-none')
    expect(screen.queryByText('$2,103.00')).not.toBeInTheDocument()
  })
})
