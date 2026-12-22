import { HydrationBoundary, dehydrate } from '@tanstack/react-query'
import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Account } from '@domains/account/model/types'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AccountDetailContent } from './AccountDetailContent'

vi.mock('@domains/strategy/strategy-list/StrategyList', () => ({ StrategyList: () => null }))
vi.mock('./TradesTab', () => ({ TradesTab: () => null }))

const detailKey = (id: string) => $api.queryOptions('get', '/api/accounts/{id}', { params: { path: { id } } }).queryKey
const portfolioKey = (accountId: string) => $api.queryOptions('get', '/api/accounts/{accountId}/portfolio', { params: { path: { accountId } } }).queryKey

const serverAccount: Account = {
  id: 'account-1',
  nickname: 'Server nickname',
  accountNoMasked: '111-***',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'MOCK',
}

const base: ApiHandlers = {
  'GET /api/accounts/{accountId}/trading-cycles': { items: [] } as never,
  'GET /api/accounts/{accountId}/ledger-totals': { currency: 'USD', deposit: 0 },
}

function renderContent(account: Account, seed: (client: ReturnType<typeof createQueryClient>) => void = () => {}) {
  const queryClient = createQueryClient()
  queryClient.setQueryData(detailKey(account.id), account)
  seed(queryClient)
  renderApp(<AccountDetailContent accountId={account.id} />, { queryClient })
  return queryClient
}

describe('AccountDetailContent', () => {
  it('keeps a newer prewarmed detail when stale destination hydration arrives', () => {
    mockApi(base)
    const serverClient = createQueryClient()
    serverClient.setQueryData(detailKey(serverAccount.id), serverAccount, { updatedAt: Date.now() - 1000 })
    const browserClient = createQueryClient()
    const prewarmed = { ...serverAccount, nickname: 'Prewarmed nickname' }
    browserClient.setQueryData(detailKey(serverAccount.id), prewarmed, { updatedAt: Date.now() })

    renderApp(
      <HydrationBoundary state={dehydrate(serverClient)}>
        <AccountDetailContent accountId={serverAccount.id} />
      </HydrationBoundary>,
      { queryClient: browserClient },
    )

    expect(screen.getByRole('heading', { name: 'Prewarmed nickname' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Server nickname' })).not.toBeInTheDocument()
  })

  it('updates the mutable account header from the detail cache without a reload', async () => {
    mockApi(base)
    const queryClient = renderContent(serverAccount)

    act(() => {
      queryClient.setQueryData(detailKey(serverAccount.id), { ...serverAccount, nickname: 'Edited nickname' })
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Edited nickname' })).toBeInTheDocument()
    })
    expect(screen.queryByRole('heading', { name: 'Server nickname' })).not.toBeInTheDocument()
  })

  it('요약의 증권사 잔고는 캐시에서 읽어 체결 무효화가 새로고침 없이 반영된다', async () => {
    mockApi({ ...base, 'GET /api/accounts/{accountId}/portfolio': (() => new Promise(() => {})) as never })
    const liveAccount: Account = { ...serverAccount, broker: 'TOSS' }
    const queryClient = renderContent(liveAccount, (client) => {
      client.setQueryData(portfolioKey(liveAccount.id), { summary: { deposit: 100, posEvalUsd: 200 } })
    })
    expect(screen.getByText('$100.00')).toBeInTheDocument()

    act(() => {
      queryClient.setQueryData(portfolioKey(liveAccount.id), { summary: { deposit: 50, posEvalUsd: 250 } })
    })
    await waitFor(() => expect(screen.getByText('$50.00')).toBeInTheDocument())
    expect(screen.getByText('$250.00')).toBeInTheDocument()
  })
})
