import { act, fireEvent, screen } from '@testing-library/react'
import { useRouter } from 'next/navigation'
import { describe, expect, it } from 'vitest'

import type { Strategy } from '@domains/strategy/model/types'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { StrategyFormPage } from './StrategyFormPage'

const initial: Strategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'TQQQ',
  cycleAutoStart: true, cycleReinvestPercent: 100,
  initialDeposit: 1000,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: ['EDIT_SEED'],
  blockedActions: [],
  currentHoldings: 0,
}

// 폼이 시드 미리보기를 읽는다(전략 정책은 renderApp의 meta)
const formApi = {
  'GET /api/trading-cycles/{id}': initial,
  'GET /api/accounts/{accountId}/trading-cycles': { items: [initial] },
  'GET /api/accounts/{accountId}/prices': { prices: [] },
  'POST /api/trading-cycles/{id}/update-validations': { fieldErrors: [], warnings: [], derived: { minSeed: 100 } },
} as never

const detailKey = $api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: initial.id } } }).queryKey

const SEED_LOCKED = '예수금은 투자금 추가·인출로 바꿉니다'

describe('StrategyFormPage', () => {
  it('수정 폼에서 취소하면 상세 페이지로 이동한다', async () => {
    mockApi(formApi)
    const queryClient = createQueryClient()
    queryClient.setQueryData(detailKey, initial)
    renderApp(<StrategyFormPage accountId="account-1" strategyId={initial.id} />, { queryClient })
    fireEvent.click(await screen.findByRole('button', { name: '취소' }))
    expect(useRouter().push).toHaveBeenCalledWith('/accounts/account-1/strategies/strategy-1')
  })

  it('passes the live detail cache to the form so trade-driven holdings changes reach it without a refresh', async () => {
    mockApi(formApi)
    const queryClient = createQueryClient()
    queryClient.setQueryData(detailKey, initial)
    renderApp(<StrategyFormPage accountId="account-1" strategyId={initial.id} />, { queryClient })
    expect(screen.queryByText(SEED_LOCKED)).not.toBeInTheDocument()

    act(() => {
      queryClient.setQueryData(detailKey, { ...initial, currentHoldings: 3, allowedActions: [], blockedActions: [{ action: 'EDIT_SEED', reasonCode: 'HAS_HOLDINGS' }] })
    })

    expect(await screen.findByText(SEED_LOCKED)).toBeInTheDocument()
  })
})
