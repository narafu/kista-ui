import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AdminAccount, AdminStrategy, AdminTrade, AdminUser } from '@domains/admin/model/types'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import { AdminTradesWorkbench } from './AdminTradesWorkbench'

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

type Handlers = Parameters<typeof mockApi>[0]
const page = <T,>(items: T[]) => ({ items, hasMore: false })

// 기본 응답 — 테스트가 필요한 것만 덮어쓴다
function setup(overrides: Handlers = {}) {
  return mockApi({
    'GET /api/admin/users': page(users) as never,
    'GET /api/admin/users/{userId}/accounts': { items: accounts },
    'GET /api/admin/trades': page(trades) as never,
    'GET /api/admin/accounts/{accountId}/strategies': { items: strategies.slice(0, 1) },
    'PATCH /api/admin/accounts/{accountId}/strategies/{strategyId}/status': undefined,
    ...overrides,
  })
}

function renderWorkbench(props: Partial<React.ComponentProps<typeof AdminTradesWorkbench>> = {}) {
  return renderApp(<AdminTradesWorkbench period={{}} {...props} />)
}

const pathsOf = (requests: ApiRequest[], method: string, path: string) =>
  requests.filter((r) => r.method === method && r.path === path)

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
  it('supports user-broker-account-strategy selection and resets lower steps', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    renderWorkbench()

    const brokerSelect = screen.getByRole('combobox', { name: '증권사 선택' })
    const accountSelect = screen.getByRole('combobox', { name: '계좌 선택' })
    const strategySelect = screen.getByRole('combobox', { name: '전략 선택' })

    expect(screen.getByRole('heading', { name: '거래 내역 필터' })).toBeInTheDocument()
    expect(brokerSelect).toBeDisabled()
    expect(accountSelect).toBeDisabled()
    expect(strategySelect).toBeDisabled()

    await pick(user, '사용자 선택', '홍길동')

    await waitFor(() => expect(pathsOf(requests, 'GET', '/api/admin/users/user-1/accounts')).toHaveLength(1))
    await waitFor(() => expect(brokerSelect).not.toBeDisabled())
    await pick(user, '증권사 선택', '토스증권')

    await waitFor(() => expect(accountSelect).not.toBeDisabled())

    await pick(user, '계좌 선택', '홍길동 계좌 · 123-45****')

    await waitFor(() => expect(pathsOf(requests, 'GET', '/api/admin/accounts/account-1/strategies')).toHaveLength(1))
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
    setup({
      'GET /api/admin/users/{userId}/accounts': {
        items: [
          ...accounts,
          { id: 'account-no-number', userId: 'user-1', ownerNickname: '홍길동', nickname: '메리츠 계좌', accountNoMasked: null, broker: 'TOSS', strategies: [] },
        ],
      },
    })

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')
    await pick(user, '증권사 선택', '토스증권')
    await user.click(await screen.findByRole('combobox', { name: '계좌 선택' }))
    expect(await screen.findByRole('option', { name: '홍길동 계좌 · 123-45****' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '메리츠 계좌' })).toBeInTheDocument()
  })

  it('toggles selected strategy status and refreshes the strategy list', async () => {
    const user = userEvent.setup()
    // 상태 변경 뒤 전역 무효화가 전략 목록을 다시 받는다 — 두 번째 응답부터 일시중지
    let strategyCalls = 0
    const { requests } = setup({
      'GET /api/admin/accounts/{accountId}/strategies': () => ({ items: [{ ...strategies[0], status: strategyCalls++ === 0 ? 'ACTIVE' : 'PAUSED' }] }),
    })

    renderWorkbench()

    await selectBrokeredAccount(user)
    await pick(user, '전략 선택', 'INFINITE · TSLA')

    await waitFor(() => expect(screen.getByText('현재 전략 상태: 운영중')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '전략 일시중지' }))

    await waitFor(() => expect(pathsOf(requests, 'PATCH', '/api/admin/accounts/account-1/strategies/strategy-1/status')).toHaveLength(1))
    expect(pathsOf(requests, 'PATCH', '/api/admin/accounts/account-1/strategies/strategy-1/status')[0].body).toEqual({ status: 'PAUSED' })
    await waitFor(() => expect(pathsOf(requests, 'GET', '/api/admin/accounts/account-1/strategies')).toHaveLength(2))
    await waitFor(() => expect(screen.getByText('현재 전략 상태: 일시중지')).toBeInTheDocument())
    expect(screen.getByRole('combobox', { name: '전략 선택' })).toHaveTextContent('INFINITE · TSLA')
    expect(screen.getByRole('button', { name: '전략 재개' })).toBeInTheDocument()
  })

  it('reports a failed strategy status toggle via the global toast only (no duplicate banner)', async () => {
    const user = userEvent.setup()
    setup({ 'PATCH /api/admin/accounts/{accountId}/strategies/{strategyId}/status': apiError(500, { detail: 'toggle failed' }) })

    renderWorkbench()

    await selectBrokeredAccount(user)
    await pick(user, '전략 선택', 'INFINITE · TSLA')
    await user.click(screen.getByRole('button', { name: '전략 일시중지' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('toggle failed'))
    expect(screen.queryByLabelText('조회 오류')).not.toBeInTheDocument()
  })

  it('선택한 사용자·계좌·전략이 서버 요청 파라미터로 실린다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    const lastTradeQuery = () => Object.fromEntries(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query)

    renderWorkbench({ period: { range: 'LAST_30_DAYS' } })

    await waitFor(() => expect(lastTradeQuery()).toEqual({ range: 'LAST_30_DAYS', size: '10' }))
    expect(await screen.findByText('TSLA')).toBeInTheDocument()

    await pick(user, '사용자 선택', '홍길동')
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: 'user-1' }))

    await pick(user, '증권사 선택', '토스증권')
    await pick(user, '계좌 선택', '홍길동 계좌 · 123-45****')
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: 'user-1', accountId: 'account-1' }))

    await pick(user, '전략 선택', 'INFINITE · TSLA')
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: 'user-1', accountId: 'account-1', strategyId: 'strategy-1' }))
  })

  it('다음 페이지가 있으면 더 보기로 커서를 이어 받는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      'GET /api/admin/trades': (req) => (req.query.get('cursor') === 'c1'
        ? page(trades.slice(1))
        : { items: trades.slice(0, 1), hasMore: true, nextCursor: 'c1' }) as never,
    })

    renderWorkbench()

    await screen.findByText('TSLA')
    await user.click(screen.getByRole('button', { name: '더 보기' }))

    expect(await screen.findByText('NVDA')).toBeInTheDocument()
    expect(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query.get('cursor')).toBe('c1')
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('방향·상태는 사용자 선택 없이 서버 조건으로 실리고 전체로 되돌리면 빠진다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    const lastTradeQuery = () => Object.fromEntries(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query)
    const labelOf = (category: 'orderDirections' | 'orderStatuses', code: string) => testMeta[category].find((i) => i.code === code)!.label

    renderWorkbench()
    await screen.findByText('TSLA')

    await pick(user, '방향 선택', labelOf('orderDirections', 'SELL'))
    await pick(user, '상태 선택', labelOf('orderStatuses', 'FILLED'))
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ direction: 'SELL', status: 'FILLED' }))

    await pick(user, '방향 선택', '전체')
    await waitFor(() => expect(lastTradeQuery()).toEqual({ status: 'FILLED', size: '10' }))
  })

  it('조건에 맞는 거래가 없으면 안내한다', async () => {
    const user = userEvent.setup()
    // 사용자 필터가 걸린 조회만 빈 결과다
    setup({ 'GET /api/admin/trades': (req) => page(req.query.get('userId') ? [] : trades) as never })
    renderWorkbench()
    await screen.findByText('TSLA')

    await pick(user, '사용자 선택', '홍길동')

    expect(await screen.findByText('조건에 맞는 거래 내역이 없습니다.')).toBeInTheDocument()
  })

  it('renders the action error as an alert with status-error tokens', async () => {
    const user = userEvent.setup()
    setup({ 'GET /api/admin/users/{userId}/accounts': apiError(500) })

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')

    const errorSection = await screen.findByLabelText('조회 오류')
    expect(errorSection).toHaveAttribute('role', 'alert')
    expect(errorSection).toHaveClass('text-status-error')
  })

  it('계좌 조회가 실패한 뒤 다른 사용자를 고르면 오류 배너가 사라진다', async () => {
    const user = userEvent.setup()
    let accountCalls = 0
    setup({ 'GET /api/admin/users/{userId}/accounts': () => (accountCalls++ === 0 ? apiError(500) : { items: accounts }) })

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')
    await screen.findByLabelText('조회 오류')

    await pick(user, '사용자 선택', '김영희')

    await waitFor(() => expect(screen.queryByLabelText('조회 오류')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('combobox', { name: '증권사 선택' })).not.toBeDisabled())
  })
})
