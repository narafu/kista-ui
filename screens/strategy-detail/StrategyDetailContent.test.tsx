import { HydrationBoundary, dehydrate } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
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
  cycleAutoStart: true, cycleReinvestPercent: 100,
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

  const openMenu = async () => {
    fireEvent.click(screen.getByRole('button', { name: '더보기' }))
    return screen.findByRole('menu')
  }

  it('allowed면 투자금 추가는 주 버튼, 투자금 인출은 더보기 메뉴 항목으로 활성이다', async () => {
    setup({})
    expect(screen.getByRole('button', { name: '투자금 추가' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '투자금 인출' })).not.toBeInTheDocument()
    const menu = await openMenu()
    expect(within(menu).getByRole('menuitem', { name: '투자금 인출' })).not.toHaveAttribute('aria-disabled', 'true')
  })

  it('allowed·blocked 어디에도 없으면(미지원·구버전 응답) 투자금 행동을 렌더하지 않는다', async () => {
    setup({ allowedActions: [], blockedActions: [] })
    expect(screen.queryByRole('button', { name: '투자금 추가' })).not.toBeInTheDocument()
    // 무한매수는 수정이 늘 남아 메뉴가 있다
    const menu = await openMenu()
    expect(within(menu).queryByRole('menuitem', { name: '투자금 인출' })).not.toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: '수정' })).toBeInTheDocument()
  })

  it('blocked 메뉴 항목은 비활성으로 보이고 사유를 설명으로 연결하며 눌러도 열리지 않는다', async () => {
    setup({
      allowedActions: ['INJECT_CAPITAL'],
      blockedActions: [{ action: 'WITHDRAW_CAPITAL', reasonCode: 'NO_WITHDRAWABLE_BALANCE' }],
    })
    const menu = await openMenu()
    const item = within(menu).getByRole('menuitem', { name: '투자금 인출' })
    expect(item).toHaveAttribute('aria-disabled', 'true')
    expect(item).toHaveAccessibleDescription('인출 가능한 예수금 없음')
    fireEvent.click(item)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '투자금 추가' })).toBeEnabled()
  })

  it('투자금 추가가 막히면 주 버튼을 비활성으로 두고 사유를 보인다', () => {
    setup({ allowedActions: [], blockedActions: [{ action: 'INJECT_CAPITAL', reasonCode: 'ARCHIVED' }] })
    const button = screen.getByRole('button', { name: '투자금 추가' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('종료된 전략')
    expect(screen.getByText('종료된 전략')).toBeVisible()
  })

  it('VR은 RESET_VR이 allowed면 메뉴에 재설정 링크를 보이고 수정은 숨긴다', async () => {
    setup({ type: 'VR', allowedActions: ['RESET_VR'] })
    const menu = await openMenu()
    expect(within(menu).getByRole('menuitem', { name: 'VR 재설정' })).toHaveAttribute('href', '/accounts/account-1/strategies/strategy-1/reconfigure-vr')
    expect(within(menu).queryByRole('menuitem', { name: '수정' })).not.toBeInTheDocument()
  })

  it('VR도 INJECT_CAPITAL·WITHDRAW_CAPITAL이 allowed면 투자금 추가·인출을 보인다', async () => {
    setup({ type: 'VR', allowedActions: ['RESET_VR', 'INJECT_CAPITAL', 'WITHDRAW_CAPITAL'] })
    expect(screen.getByRole('button', { name: '투자금 추가' })).toBeEnabled()
    const menu = await openMenu()
    expect(within(menu).getByRole('menuitem', { name: '투자금 인출' })).toBeInTheDocument()
  })

  it('종료된 VR은 재설정이 비활성 메뉴 항목이고 사유가 설명으로 연결된다', async () => {
    setup({ type: 'VR', allowedActions: [], blockedActions: [{ action: 'RESET_VR', reasonCode: 'ARCHIVED' }] })
    const menu = await openMenu()
    const item = within(menu).getByRole('menuitem', { name: 'VR 재설정' })
    expect(item).not.toHaveAttribute('href')
    expect(item).toHaveAttribute('aria-disabled', 'true')
    expect(item).toHaveAccessibleDescription('종료된 전략')
  })

  it('종료된 무한매수는 수정까지 막는다', async () => {
    setup({
      allowedActions: [],
      blockedActions: (['INJECT_CAPITAL', 'WITHDRAW_CAPITAL', 'EDIT_SEED'] as const).map((action) => ({ action, reasonCode: 'ARCHIVED' })),
    })
    expect(screen.getByRole('button', { name: '투자금 추가' })).toHaveAccessibleDescription('종료된 전략')
    const menu = await openMenu()
    for (const name of ['투자금 인출', '수정']) {
      expect(within(menu).getByRole('menuitem', { name })).toHaveAccessibleDescription('종료된 전략')
    }
  })

  it('보유가 있어 시드 수정이 막혀도 무한매수의 수정 링크는 남는다', async () => {
    setup({ allowedActions: [], blockedActions: [{ action: 'EDIT_SEED', reasonCode: 'HAS_HOLDINGS' }] })
    const menu = await openMenu()
    expect(within(menu).getByRole('menuitem', { name: '수정' })).toHaveAttribute('href', '/accounts/account-1/strategies/strategy-1/edit')
  })

  it('DCA의 수정은 EDIT_DCA_CONFIG 판정을 따른다', async () => {
    setup({ type: 'DCA', allowedActions: [], blockedActions: [{ action: 'EDIT_DCA_CONFIG', reasonCode: 'ARCHIVED' }] })
    const menu = await openMenu()
    expect(within(menu).getByRole('menuitem', { name: '수정' })).toHaveAccessibleDescription('종료된 전략')
  })

  it.each([
    ['투자금 추가', '진행 중인 사이클에 예수금·주식을 추가합니다.', '추가 예수금'],
    ['투자금 인출', '진행 중인 사이클에서 예수금·주식을 인출합니다.', '인출 예수금'],
  ] as const)('"%s" 버튼은 같은 화면에서 다이얼로그를 열고 취소로 닫는다', async (name, description, field) => {
    const queryClient = createClient()
    queryClient.setQueryData(accountKey(serverAccount.id), serverAccount)
    queryClient.setQueryData(strategyKey(serverStrategy.id), { ...serverStrategy, ledgerDeposit: 500 })
    renderApp(content(), { queryClient })

    if (name === '투자금 추가') fireEvent.click(screen.getByRole('button', { name }))
    else fireEvent.click(within(await openMenu()).getByRole('menuitem', { name }))

    const dialog = await screen.findByRole('dialog', { name })
    expect(dialog).toHaveTextContent(description)
    expect(screen.getByLabelText(field)).toBeInTheDocument()
    expect(useRouter().push).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '취소' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name })).not.toBeInTheDocument())
  })
})
