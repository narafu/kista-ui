import { HydrationBoundary, dehydrate } from '@tanstack/react-query'
import { act, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Account } from '@entities/account'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query'
import { apiError, mockApi, type ApiHandlers } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { AccountDetailContent } from './AccountDetailContent'

const { tabsMock } = vi.hoisted(() => ({ tabsMock: vi.fn((_props: unknown) => null) }))

vi.mock('./AccountDetailTabs', () => ({
  AccountDetailTabs: (props: unknown) => tabsMock(props),
}))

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

const ledgerTotals: ApiHandlers = {
  'GET /api/accounts/{accountId}/ledger-totals': { currency: 'USD', deposit: 0 },
}

function renderContent(account: Account, seed: (client: ReturnType<typeof createQueryClient>) => void = () => {}) {
  const queryClient = createQueryClient()
  queryClient.setQueryData(detailKey(account.id), account)
  seed(queryClient)
  renderApp(<AccountDetailContent accountId={account.id} initialAccount={account} />, { queryClient })
  return queryClient
}

describe('AccountDetailContent', () => {
  it('keeps a newer prewarmed detail when stale destination hydration arrives', () => {
    mockApi(ledgerTotals)
    const serverClient = createQueryClient()
    serverClient.setQueryData(detailKey(serverAccount.id), serverAccount, { updatedAt: Date.now() - 1000 })
    const browserClient = createQueryClient()
    const prewarmed = { ...serverAccount, nickname: 'Prewarmed nickname' }
    browserClient.setQueryData(detailKey(serverAccount.id), prewarmed, { updatedAt: Date.now() })

    renderApp(
      <HydrationBoundary state={dehydrate(serverClient)}>
        <AccountDetailContent accountId={serverAccount.id} initialAccount={serverAccount} />
      </HydrationBoundary>,
      { queryClient: browserClient },
    )

    expect(screen.getByRole('heading', { name: 'Prewarmed nickname' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Server nickname' })).not.toBeInTheDocument()
  })

  it('updates the mutable account header from the detail cache without a reload', async () => {
    mockApi(ledgerTotals)
    const queryClient = renderContent(serverAccount)

    act(() => {
      queryClient.setQueryData(detailKey(serverAccount.id), { ...serverAccount, nickname: 'Edited nickname' })
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Edited nickname' })).toBeInTheDocument()
    })
    expect(screen.queryByRole('heading', { name: 'Server nickname' })).not.toBeInTheDocument()
  })

  it('reads deposit and evaluation from the portfolio cache so trade invalidation updates them without a refresh', async () => {
    mockApi(ledgerTotals)
    const liveAccount: Account = { ...serverAccount, broker: 'TOSS' }
    const queryClient = renderContent(liveAccount, (client) => {
      client.setQueryData(portfolioKey(liveAccount.id), { summary: { deposit: 100, posEvalUsd: 200 } })
    })

    expect(tabsMock).toHaveBeenLastCalledWith(expect.objectContaining({ deposit: 100, posEvalUsd: 200 }))

    act(() => {
      queryClient.setQueryData(portfolioKey(liveAccount.id), { summary: { deposit: 50, posEvalUsd: 250 } })
    })

    await waitFor(() => {
      expect(tabsMock).toHaveBeenLastCalledWith(expect.objectContaining({ deposit: 50, posEvalUsd: 250 }))
    })
  })

  it('전략 합산 조회가 실패하면 ledgerTotalsError를 넘긴다', async () => {
    mockApi({
      'GET /api/accounts/{accountId}/ledger-totals': apiError(500),
      'GET /api/accounts/{accountId}/portfolio': {
        positions: [],
        summary: { totalAsset: 0, totalEvalProfit: 0, totalReturnRate: 0, totalAssetActual: 0, evalProfitUsdSum: 0, deposit: 0, posEvalUsd: 0, exchangeRateKrwPerUsd: 0 },
      },
    })
    renderContent({ ...serverAccount, broker: 'TOSS' })

    await waitFor(() => {
      expect(tabsMock).toHaveBeenCalledWith(expect.objectContaining({ ledgerTotalsError: true }))
    })
  })
})
