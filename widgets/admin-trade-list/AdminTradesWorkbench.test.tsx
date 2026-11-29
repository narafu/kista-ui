import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PropsWithChildren } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listAdminStrategies,
  listAdminTrades,
  listAdminUserAccounts,
  listAdminUsers,
  updateAdminStrategyStatus,
} from '@entities/admin/api'
import type { AdminAccount, AdminStrategy, AdminTrade, AdminUser } from '@entities/admin'
import { AdminTradesWorkbench } from './AdminTradesWorkbench'

vi.mock('@entities/meta', async () => {
  const { testLabelOf } = await import('@entities/meta/__fixtures__/testMeta')
  return { useMeta: () => ({ labelOf: testLabelOf, findTicker: () => undefined }) }
})

const toastError = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast: { error: toastError, success: vi.fn() } }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

// 훅(entities/admin/hooks/useAdminQueries.ts)이 '../api'(=이 경로)를 직접 import해서 호출한다 —
// '@entities/admin'(index.ts 배럴) 자체를 mock하면 훅 내부에서 쓰는 실제 api 함수는 그대로 남아
// 실제 네트워크 호출을 시도한다. 훅이 실제로 참조하는 모듈 경로를 mock해야 한다.
vi.mock('@entities/admin/api', async () => {
  const actual = await vi.importActual<typeof import('@entities/admin/api')>('@entities/admin/api')

  return {
    ...actual,
    listAdminUsers: vi.fn(),
    listAdminUserAccounts: vi.fn(),
    listAdminTrades: vi.fn(),
    listAdminStrategies: vi.fn(),
    updateAdminStrategyStatus: vi.fn(),
  }
})

const trades: AdminTrade[] = [
  {
    id: 'trade-1',
    userId: 'user-1',
    accountId: 'account-1',
    strategyId: 'strategy-1',
    ownerNickname: '홍길동',
    strategyType: 'INFINITE',
    tradeDate: '2026-07-01',
    ticker: 'TSLA',
    direction: 'BUY',
    orderType: 'MOC',
    timing: 'AT_CLOSE',
    quantity: 3,
    price: 312.45,
    status: 'PLACED',
    currency: null,
  },
  {
    id: 'trade-2',
    userId: 'user-2',
    accountId: 'account-2',
    strategyId: 'strategy-2',
    ownerNickname: '김영희',
    strategyType: 'SINGLE',
    tradeDate: '2026-06-30',
    ticker: 'NVDA',
    direction: 'SELL',
    orderType: 'LIMIT',
    timing: 'AT_CLOSE',
    quantity: 1,
    price: 144.3,
    status: 'FILLED',
    currency: null,
  },
]

const users = [
  { id: 'user-1', nickname: '홍길동' },
  { id: 'user-2', nickname: '김영희' },
] as AdminUser[]

const accounts: AdminAccount[] = [
  {
    id: 'account-1',
    userId: 'user-1',
    ownerNickname: '홍길동',
    nickname: '홍길동 계좌',
    accountNoMasked: '123-45****',
    broker: 'TOSS',
    strategies: [],
  },
  {
    id: 'account-2',
    userId: 'user-2',
    ownerNickname: '김영희',
    nickname: '김영희 계좌',
    accountNoMasked: '987-65****',
    broker: 'TOSS',
    strategies: [],
  },
]

const strategies: AdminStrategy[] = [
  {
    id: 'strategy-1',
    type: 'INFINITE',
    status: 'ACTIVE',
    ticker: 'TSLA',
    cycleSeedType: 'MANUAL',
  },
  {
    id: 'strategy-2',
    type: 'SINGLE',
    status: 'PAUSED',
    ticker: 'NVDA',
    cycleSeedType: 'AUTO',
  },
]

const listAdminUsersMock = vi.mocked(listAdminUsers)
const listAdminUserAccountsMock = vi.mocked(listAdminUserAccounts)
const listAdminTradesMock = vi.mocked(listAdminTrades)
const listAdminStrategiesMock = vi.mocked(listAdminStrategies)
const updateAdminStrategyStatusMock = vi.mocked(updateAdminStrategyStatus)

function createWrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

function renderWorkbench(props: Partial<React.ComponentProps<typeof AdminTradesWorkbench>> = {}) {
  return render(<AdminTradesWorkbench size={10} {...props} />, { wrapper: createWrapper() })
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string, option: string) {
  await user.click(await screen.findByRole('combobox', { name }))
  await user.click(await screen.findByRole('option', { name: option }))
}

async function selectBrokeredAccount(user: ReturnType<typeof userEvent.setup>) {
  await pick(user, '사용자 선택', '홍길동')
  await pick(user, '증권사 선택', '토스증권')
  await pick(user, '계좌 선택', '홍길동 계좌 · 123-45****')
}


describe('AdminTradesWorkbench', () => {
  beforeEach(() => {
    listAdminUsersMock.mockReset().mockResolvedValue({ items: users, hasMore: false })
    listAdminUserAccountsMock.mockReset().mockResolvedValue(accounts)
    listAdminTradesMock.mockReset().mockResolvedValue({ items: trades, hasMore: false })
    listAdminStrategiesMock.mockReset().mockResolvedValue(strategies.slice(0, 1))
    updateAdminStrategyStatusMock.mockReset().mockResolvedValue(undefined)
  })

  it('supports user-broker-account-strategy selection and resets lower steps', async () => {
    const user = userEvent.setup()
    renderWorkbench()

    const brokerSelect = screen.getByRole('combobox', { name: '증권사 선택' })
    const accountSelect = screen.getByRole('combobox', { name: '계좌 선택' })
    const strategySelect = screen.getByRole('combobox', { name: '전략 선택' })

    expect(screen.getByRole('heading', { name: '거래 내역 필터' })).toBeInTheDocument()
    expect(brokerSelect).toBeDisabled()
    expect(accountSelect).toBeDisabled()
    expect(strategySelect).toBeDisabled()

    await pick(user, '사용자 선택', '홍길동')

    await waitFor(() => expect(listAdminUserAccountsMock).toHaveBeenCalledWith('user-1'))
    await waitFor(() => expect(brokerSelect).not.toBeDisabled())
    await pick(user, '증권사 선택', '토스증권')

    await waitFor(() => expect(accountSelect).not.toBeDisabled())

    await pick(user, '계좌 선택', '홍길동 계좌 · 123-45****')

    await waitFor(() => expect(listAdminStrategiesMock).toHaveBeenCalledWith('account-1'))
    await waitFor(() => expect(strategySelect).not.toBeDisabled())

    await pick(user, '전략 선택', 'INFINITE · TSLA')

    expect(screen.getByText('현재 전략 상태: 운영중')).toBeInTheDocument()

    // 사용자 재선택 시 하위 단계 초기화
    await pick(user, '사용자 선택', '김영희')

    await waitFor(() => expect(brokerSelect).toHaveTextContent('증권사 선택'))
    expect(accountSelect).toHaveTextContent('계좌 선택')
    expect(strategySelect).toHaveTextContent('전략 선택')
    expect(brokerSelect).not.toBeDisabled()
    expect(strategySelect).toBeDisabled()
    // Select를 다섯 번 열고 고르는 흐름이라 전체 스위트 부하에서 기본 5초를 넘긴다
  }, 15000)

  it('계좌 선택지는 계좌명과 마스킹 번호로, 계좌번호가 없는 계좌는 계좌명만으로 보여 준다', async () => {
    const user = userEvent.setup()
    listAdminUserAccountsMock.mockReset().mockResolvedValue([
      ...accounts,
      { id: 'account-no-number', userId: 'user-1', ownerNickname: '홍길동', nickname: '메리츠 계좌', accountNoMasked: null, broker: 'TOSS', strategies: [] },
    ])

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')
    await pick(user, '증권사 선택', '토스증권')
    await user.click(await screen.findByRole('combobox', { name: '계좌 선택' }))
    expect(await screen.findByRole('option', { name: '홍길동 계좌 · 123-45****' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '메리츠 계좌' })).toBeInTheDocument()
  })

  it('toggles selected strategy status and refreshes the strategy list', async () => {
    const user = userEvent.setup()
    listAdminStrategiesMock.mockReset()
      .mockResolvedValueOnce(strategies.slice(0, 1))
      .mockResolvedValueOnce([{ ...strategies[0], status: 'PAUSED' }])

    renderWorkbench()

    await selectBrokeredAccount(user)
    await pick(user, '전략 선택', 'INFINITE · TSLA')

    await waitFor(() => expect(screen.getByText('현재 전략 상태: 운영중')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '전략 일시중지' }))

    await waitFor(() => expect(updateAdminStrategyStatusMock).toHaveBeenCalledWith('account-1', 'strategy-1', 'PAUSED'))
    await waitFor(() => expect(listAdminStrategiesMock).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByText('현재 전략 상태: 일시중지')).toBeInTheDocument())
    expect(screen.getByRole('combobox', { name: '전략 선택' })).toHaveTextContent('INFINITE · TSLA')
    expect(screen.getByRole('button', { name: '전략 재개' })).toBeInTheDocument()
  })

  it('reports a failed strategy status toggle via the hook toast only (no duplicate banner)', async () => {
    const user = userEvent.setup()
    updateAdminStrategyStatusMock.mockReset().mockRejectedValue(new Error('toggle failed'))

    renderWorkbench()

    await selectBrokeredAccount(user)
    await pick(user, '전략 선택', 'INFINITE · TSLA')
    await user.click(screen.getByRole('button', { name: '전략 일시중지' }))

    await waitFor(() => expect(toastError).toHaveBeenCalledWith('전략 상태 변경에 실패했습니다.'))
    expect(screen.queryByLabelText('조회 오류')).not.toBeInTheDocument()
  })

  it('선택한 사용자·계좌·전략이 서버 요청 파라미터로 실린다', async () => {
    const user = userEvent.setup()

    renderWorkbench({ from: '2026-06-01', to: '2026-07-01' })

    await waitFor(() => expect(listAdminTradesMock).toHaveBeenCalledWith({ from: '2026-06-01', to: '2026-07-01', size: 10, cursor: undefined }))
    expect(await screen.findByText('TSLA')).toBeInTheDocument()

    await pick(user, '사용자 선택', '홍길동')
    await waitFor(() => expect(listAdminTradesMock).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'user-1' })))

    await pick(user, '증권사 선택', '토스증권')
    await pick(user, '계좌 선택', '홍길동 계좌 · 123-45****')
    await waitFor(() => expect(listAdminTradesMock).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'user-1', accountId: 'account-1' })))

    await pick(user, '전략 선택', 'INFINITE · TSLA')
    await waitFor(() => expect(listAdminTradesMock).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'user-1', accountId: 'account-1', strategyId: 'strategy-1' })))
  })

  it('다음 페이지가 있으면 더 보기로 커서를 이어 받는다', async () => {
    const user = userEvent.setup()
    listAdminTradesMock.mockReset()
      .mockResolvedValueOnce({ items: trades.slice(0, 1), hasMore: true, nextCursor: 'c1' })
      .mockResolvedValueOnce({ items: trades.slice(1), hasMore: false })

    renderWorkbench()

    await screen.findByText('TSLA')
    await user.click(screen.getByRole('button', { name: '더 보기' }))

    expect(await screen.findByText('NVDA')).toBeInTheDocument()
    expect(listAdminTradesMock).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'c1' }))
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('조건에 맞는 거래가 없으면 안내한다', async () => {
    const user = userEvent.setup()
    renderWorkbench()
    await screen.findByText('TSLA')

    listAdminTradesMock.mockResolvedValue({ items: [], hasMore: false })
    await pick(user, '사용자 선택', '홍길동')

    expect(await screen.findByText('조건에 맞는 거래 내역이 없습니다.')).toBeInTheDocument()
  })

  it('renders the action error as an alert with status-error tokens', async () => {
    const user = userEvent.setup()
    listAdminUserAccountsMock.mockReset().mockRejectedValue(new Error('accounts failed'))

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')

    const errorSection = await screen.findByLabelText('조회 오류')
    expect(errorSection).toHaveAttribute('role', 'alert')
    expect(errorSection).toHaveClass('text-status-error')
  })

  it('계좌 조회가 실패한 뒤 다른 사용자를 고르면 오류 배너가 사라진다', async () => {
    const user = userEvent.setup()
    listAdminUserAccountsMock.mockReset().mockRejectedValueOnce(new Error('accounts failed')).mockResolvedValue(accounts)

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')
    await screen.findByLabelText('조회 오류')

    await pick(user, '사용자 선택', '김영희')

    await waitFor(() => expect(screen.queryByLabelText('조회 오류')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('combobox', { name: '증권사 선택' })).not.toBeDisabled())
  })
})
