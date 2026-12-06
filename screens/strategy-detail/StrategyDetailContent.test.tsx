import { HydrationBoundary, dehydrate } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useRouter } from 'next/navigation'
import { describe, expect, it, vi } from 'vitest'

import type { Account } from '@domains/account/model/types'
import type { Strategy } from '@domains/strategy/model/types'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { renderApp } from '@testing/renderApp'
import { StrategyDetailContent } from './StrategyDetailContent'

vi.mock('./StrategyDetail', () => ({
  StrategyDetail: () => <div data-testid="infinite-detail" />,
}))
vi.mock('./DcaStrategyDetail', () => ({
  DcaStrategyDetail: () => <div data-testid="dca-detail" />,
}))

const serverAccount: Account = {
  id: 'account-1',
  nickname: 'Server account',
  accountNoMasked: '111-***',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'MOCK',
}

const serverStrategy: Strategy = {
  id: 'strategy-1',
  accountId: serverAccount.id,
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'TQQQ',
  cycleSeedType: 'MAX',
  initialDeposit: 1000,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: ['INJECT_CAPITAL', 'WITHDRAW_CAPITAL'],
  blockedActions: [],
}

const accountKey = (id: string) => $api.queryOptions('get', '/api/accounts/{id}', { params: { path: { id } } }).queryKey
const strategyKey = (id: string) => $api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id } } }).queryKey

function createClient() {
  const client = createQueryClient()
  client.setQueryDefaults([], { staleTime: Infinity })
  return client
}

function content() {
  return (
    <StrategyDetailContent accountId={serverAccount.id} strategyId={serverStrategy.id} />
  )
}

describe('StrategyDetailContent', () => {
  it('keeps newer prewarmed detail data when stale destination hydration arrives', () => {
    const serverClient = createClient()
    serverClient.setQueryData(accountKey(serverAccount.id), serverAccount, { updatedAt: 100 })
    serverClient.setQueryData(strategyKey(serverStrategy.id), serverStrategy, { updatedAt: 100 })
    const browserClient = createClient()
    browserClient.setQueryData(accountKey(serverAccount.id), { ...serverAccount, nickname: 'Prewarmed account' }, { updatedAt: 200 })
    browserClient.setQueryData(strategyKey(serverStrategy.id), { ...serverStrategy, ticker: 'SOXL' }, { updatedAt: 200 })

    renderApp(
      <HydrationBoundary state={dehydrate(serverClient)}>
        {content()}
      </HydrationBoundary>,
      { queryClient: browserClient },
    )

    expect(screen.getByRole('heading', { name: 'SOXL' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Prewarmed account/ })).toBeInTheDocument()
  })

  it('updates the strategy and account headers from detail caches without a reload', async () => {
    const queryClient = createClient()
    queryClient.setQueryData(accountKey(serverAccount.id), serverAccount)
    queryClient.setQueryData(strategyKey(serverStrategy.id), serverStrategy)
    renderApp(content(), { queryClient })

    act(() => {
      queryClient.setQueryData(accountKey(serverAccount.id), { ...serverAccount, nickname: 'Edited account' })
      queryClient.setQueryData(strategyKey(serverStrategy.id), { ...serverStrategy, ticker: 'MAGX' })
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'MAGX' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Edited account/ })).toBeInTheDocument()
    })
  })

  it('DCA 전략은 dca 유무와 무관하게 DcaStrategyDetail로 분기하고 StrategyDetail은 렌더하지 않는다', () => {
    const dcaStrategy: Strategy = { ...serverStrategy, type: 'DCA' }
    const queryClient = createClient()
    queryClient.setQueryData(accountKey(serverAccount.id), serverAccount)
    queryClient.setQueryData(strategyKey(serverStrategy.id), dcaStrategy)
    renderApp(content(), { queryClient })

    expect(screen.getByTestId('dca-detail')).toBeInTheDocument()
    expect(screen.queryByTestId('infinite-detail')).not.toBeInTheDocument()
  })

  const setup = (over: Partial<Strategy>) => {
    const queryClient = createClient()
    queryClient.setQueryData(accountKey(serverAccount.id), serverAccount)
    queryClient.setQueryData(strategyKey(serverStrategy.id), { ...serverStrategy, ...over })
    renderApp(content(), { queryClient })
  }

  it.each(['투자금 추가', '투자금 인출'])('allowed면 "%s" 버튼이 활성으로 보인다', (name) => {
    setup({})
    expect(screen.getByRole('button', { name })).toBeEnabled()
  })

  it('allowed·blocked 어디에도 없으면(미지원·구버전 응답) 두 버튼을 렌더하지 않는다', () => {
    setup({ allowedActions: [], blockedActions: [] })
    expect(screen.queryByRole('button', { name: '투자금 추가' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '투자금 인출' })).not.toBeInTheDocument()
  })

  it('blocked면 버튼을 비활성으로 보이고 사유 라벨을 설명으로 연결하며 클릭해도 열리지 않는다', () => {
    setup({
      allowedActions: ['INJECT_CAPITAL'],
      blockedActions: [{ action: 'WITHDRAW_CAPITAL', reasonCode: 'NO_WITHDRAWABLE_BALANCE' }],
    })
    const button = screen.getByRole('button', { name: '투자금 인출' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('인출 가능한 예수금 없음')
    expect(screen.getByText('인출 가능한 예수금 없음')).toBeVisible()
    fireEvent.click(button)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '투자금 추가' })).toBeEnabled()
  })

  it('VR은 RESET_VR이 allowed면 재설정 링크를 보이고 수정은 숨긴다', () => {
    setup({ type: 'VR', allowedActions: ['RESET_VR'] })
    expect(screen.getByRole('link', { name: 'VR 재설정' })).toHaveAttribute('href', '/accounts/account-1/strategies/strategy-1/reconfigure-vr')
    expect(screen.queryByRole('link', { name: '수정' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '수정' })).not.toBeInTheDocument()
  })

  it('VR도 INJECT_CAPITAL·WITHDRAW_CAPITAL이 allowed면 투자금 추가·인출 버튼을 보인다', () => {
    setup({ type: 'VR', allowedActions: ['RESET_VR', 'INJECT_CAPITAL', 'WITHDRAW_CAPITAL'] })
    expect(screen.getByRole('button', { name: '투자금 추가' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '투자금 인출' })).toBeEnabled()
  })

  it('종료된 VR은 재설정이 비활성 버튼이고 사유가 설명으로 연결된다', () => {
    setup({ type: 'VR', allowedActions: [], blockedActions: [{ action: 'RESET_VR', reasonCode: 'ARCHIVED' }] })
    expect(screen.queryByRole('link', { name: 'VR 재설정' })).not.toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'VR 재설정' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('종료된 전략')
  })

  it('종료된 무한매수는 수정까지 막고 같은 사유는 한 번만 보인다', () => {
    setup({
      allowedActions: [],
      blockedActions: (['INJECT_CAPITAL', 'WITHDRAW_CAPITAL', 'EDIT_SEED'] as const).map((action) => ({ action, reasonCode: 'ARCHIVED' })),
    })
    expect(screen.queryByRole('link', { name: '수정' })).not.toBeInTheDocument()
    for (const name of ['투자금 추가', '투자금 인출', '수정']) {
      expect(screen.getByRole('button', { name })).toHaveAccessibleDescription('종료된 전략')
    }
    expect(screen.getAllByText('종료된 전략')).toHaveLength(1)
  })

  it('보유가 있어 시드 수정이 막혀도 무한매수의 수정 링크는 남는다', () => {
    setup({ allowedActions: [], blockedActions: [{ action: 'EDIT_SEED', reasonCode: 'HAS_HOLDINGS' }] })
    expect(screen.getByRole('link', { name: '수정' })).toBeInTheDocument()
  })

  it('DCA의 수정은 EDIT_DCA_CONFIG 판정을 따른다', () => {
    setup({ type: 'DCA', allowedActions: [], blockedActions: [{ action: 'EDIT_DCA_CONFIG', reasonCode: 'ARCHIVED' }] })
    expect(screen.queryByRole('link', { name: '수정' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '수정' })).toHaveAccessibleDescription('종료된 전략')
  })

  it.each([
    ['투자금 추가', '진행 중인 사이클에 예수금을 추가합니다.', '추가 예수금'],
    ['투자금 인출', '진행 중인 사이클에서 예수금을 인출합니다.', '인출 예수금'],
  ] as const)('"%s" 버튼은 같은 화면에서 다이얼로그를 열고 취소로 닫는다', async (name, description, field) => {
    const queryClient = createClient()
    queryClient.setQueryData(accountKey(serverAccount.id), serverAccount)
    queryClient.setQueryData(strategyKey(serverStrategy.id), { ...serverStrategy, ledgerDeposit: 500 })
    renderApp(content(), { queryClient })

    fireEvent.click(screen.getByRole('button', { name }))

    const dialog = await screen.findByRole('dialog', { name })
    expect(dialog).toHaveTextContent(description)
    expect(screen.getByLabelText(field)).toBeInTheDocument()
    expect(useRouter().push).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name })).not.toBeInTheDocument())
  })
})
