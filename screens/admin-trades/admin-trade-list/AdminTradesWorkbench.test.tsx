import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it } from 'vitest'
import { apiError, mockApi, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import type { AdminAccount, AdminStrategy, AdminTrade, AdminUser } from '@domains/admin/model/types'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import { AdminTradesWorkbench } from './AdminTradesWorkbench'

// 화면이 URL의 id를 UUID 형식으로 검사하므로 고정 UUID를 쓴다
const USER_1 = '00000000-0000-4000-8000-000000000001'
const USER_2 = '00000000-0000-4000-8000-000000000002'
const ACCOUNT_1 = '00000000-0000-4000-8000-0000000000a1'
const ACCOUNT_2 = '00000000-0000-4000-8000-0000000000a2'
const ACCOUNT_NO_NUMBER = '00000000-0000-4000-8000-0000000000a3'
const STRATEGY_1 = '00000000-0000-4000-8000-0000000000b1'
const STRATEGY_2 = '00000000-0000-4000-8000-0000000000b2'

const trades: AdminTrade[] = [
  {
    id: 'trade-1',
    userId: USER_1,
    accountId: ACCOUNT_1,
    strategyId: STRATEGY_1,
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
    userId: USER_2,
    accountId: ACCOUNT_2,
    strategyId: STRATEGY_2,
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
  { id: USER_1, nickname: '홍길동' },
  { id: USER_2, nickname: '김영희' },
] as AdminUser[]

const accounts: AdminAccount[] = [
  {
    id: ACCOUNT_1,
    userId: USER_1,
    ownerNickname: '홍길동',
    nickname: '홍길동 계좌',
    accountNoMasked: '123-45****',
    broker: 'TOSS',
    strategies: [], // withStrategy로 채운다
  },
  {
    id: ACCOUNT_2,
    userId: USER_2,
    ownerNickname: '김영희',
    nickname: '김영희 계좌',
    accountNoMasked: '987-65****',
    broker: 'TOSS',
    strategies: [],
  },
]

const strategies: AdminStrategy[] = [
  {
    id: STRATEGY_1,
    type: 'INFINITE',
    status: 'ACTIVE',
    ticker: 'TSLA',
    cycleAutoStart: false,
    cycleReinvestPercent: 100,
  },
  {
    id: STRATEGY_2,
    type: 'SINGLE',
    status: 'PAUSED',
    ticker: 'NVDA',
    cycleAutoStart: true,
    cycleReinvestPercent: 100,
  },
]

// 계좌 응답이 계좌별 전략 목록을 함께 준다 — 첫 계좌에 전략을 싣는다
const accountsWith = (strategy: AdminStrategy = strategies[0]) => ({ items: [{ ...accounts[0], strategies: [strategy] }, accounts[1]] })

type Handlers = Parameters<typeof mockApi>[0]
const page = <T,>(items: T[]) => ({ items, hasMore: false })

// 기본 응답 — 테스트가 필요한 것만 덮어쓴다
function setup(overrides: Handlers = {}) {
  return mockApi({
    'GET /api/admin/users': page(users) as never,
    'GET /api/admin/users/{userId}/accounts': accountsWith(),
    'GET /api/admin/trades': page(trades) as never,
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

async function selectAccount(user: ReturnType<typeof userEvent.setup>) {
  await pick(user, '사용자 선택', '홍길동')
  await pick(user, '계좌 선택', '토스증권 · 홍길동 계좌 · 123-45****')
}


// 필터는 URL에 남는다 — 테스트끼리 새지 않게 매번 비운다
const visit = (search = '') => window.history.replaceState(null, '', `/admin/trades${search}`)
const urlParams = () => Object.fromEntries(new URLSearchParams(window.location.search))

describe('AdminTradesWorkbench', () => {
  beforeEach(() => visit())

  it('supports user-account-strategy selection and resets lower steps', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    renderWorkbench()

    // 증권사는 거래 조회 조건이 아니라 단계로 두지 않는다
    expect(screen.queryByRole('combobox', { name: '증권사 선택' })).not.toBeInTheDocument()
    const accountSelect = screen.getByRole('combobox', { name: '계좌 선택' })
    const strategySelect = screen.getByRole('combobox', { name: '전략 선택' })

    expect(screen.getByRole('heading', { name: '거래 내역 필터' })).toBeInTheDocument()
    expect(accountSelect).toBeDisabled()
    expect(strategySelect).toBeDisabled()

    await pick(user, '사용자 선택', '홍길동')

    await waitFor(() => expect(pathsOf(requests, 'GET', `/api/admin/users/${USER_1}/accounts`)).toHaveLength(1))
    await waitFor(() => expect(accountSelect).not.toBeDisabled())

    await pick(user, '계좌 선택', '토스증권 · 홍길동 계좌 · 123-45****')

    // 전략 후보는 계좌 응답에 실려 와 따로 조회하지 않는다
    await waitFor(() => expect(strategySelect).not.toBeDisabled())
    expect(pathsOf(requests, 'GET', `/api/admin/accounts/${ACCOUNT_1}/strategies`)).toHaveLength(0)

    await pick(user, '전략 선택', 'INFINITE · TSLA')

    expect(screen.getByText('현재 전략 상태: 운영중')).toBeInTheDocument()

    // 사용자 재선택 시 하위 단계 초기화
    await pick(user, '사용자 선택', '김영희')

    await waitFor(() => expect(accountSelect).toHaveTextContent('계좌 선택'))
    expect(strategySelect).toHaveTextContent('전략 선택')
    expect(accountSelect).not.toBeDisabled()
    expect(strategySelect).toBeDisabled()
    // Select를 네 번 열고 고르는 흐름이라 전체 스위트 부하에서 기본 5초를 넘긴다
  }, 15000)

  it('계좌 선택지는 증권사·계좌명·마스킹 번호로, 계좌번호가 없는 계좌는 번호 없이 보여 준다', async () => {
    const user = userEvent.setup()
    setup({
      'GET /api/admin/users/{userId}/accounts': {
        items: [
          ...accountsWith().items,
          { id: ACCOUNT_NO_NUMBER, userId: USER_1, ownerNickname: '홍길동', nickname: '메리츠 계좌', accountNoMasked: null, broker: 'TOSS', strategies: [] },
        ],
      },
    })

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')
    await user.click(await screen.findByRole('combobox', { name: '계좌 선택' }))
    expect(await screen.findByRole('option', { name: '토스증권 · 홍길동 계좌 · 123-45****' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '토스증권 · 메리츠 계좌' })).toBeInTheDocument()
  })

  it('toggles selected strategy status and refreshes the strategy list', async () => {
    const user = userEvent.setup()
    // 상태 변경 뒤 전역 무효화가 전략 목록을 다시 받는다 — 두 번째 응답부터 일시중지
    let strategyCalls = 0
    const { requests } = setup({
      'GET /api/admin/users/{userId}/accounts': () => accountsWith({ ...strategies[0], status: strategyCalls++ === 0 ? 'ACTIVE' : 'PAUSED' }),
    })

    const { queryClient } = renderWorkbench()
    // 운영 로그는 다른 화면의 캐시다 — 다시 열 때 새로 받게 무효화만 본다
    const logsKey = ['get', '/api/admin/logs/errors']
    queryClient.setQueryData(logsKey, {})

    await selectAccount(user)
    await pick(user, '전략 선택', 'INFINITE · TSLA')

    await waitFor(() => expect(screen.getByText('현재 전략 상태: 운영중')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: '전략 일시중지' }))
    // 실제 자동매매를 멈추는 조작이라 확인 전에는 요청하지 않는다
    const dialog = await screen.findByRole('alertdialog')
    // 대상 사용자·계좌와 오늘 미체결 주문 취소를 밝힌다
    expect(dialog).toHaveTextContent(/홍길동.*사용자의 토스증권 · 홍길동 계좌 · 123-45\*\*\*\* 계좌에서 INFINITE · TSLA 전략/)
    expect(dialog).toHaveTextContent('오늘 접수된 미체결 주문을 취소합니다')
    expect(pathsOf(requests, 'PATCH', `/api/admin/accounts/${ACCOUNT_1}/strategies/${STRATEGY_1}/status`)).toHaveLength(0)
    const tradesBefore = pathsOf(requests, 'GET', '/api/admin/trades').length
    await user.click(within(dialog).getByRole('button', { name: '일시중지' }))

    await waitFor(() => expect(pathsOf(requests, 'PATCH', `/api/admin/accounts/${ACCOUNT_1}/strategies/${STRATEGY_1}/status`)).toHaveLength(1))
    expect(pathsOf(requests, 'PATCH', `/api/admin/accounts/${ACCOUNT_1}/strategies/${STRATEGY_1}/status`)[0].body).toEqual({ status: 'PAUSED' })
    await waitFor(() => expect(pathsOf(requests, 'GET', `/api/admin/users/${USER_1}/accounts`)).toHaveLength(2))
    await waitFor(() => expect(screen.getByText('현재 전략 상태: 일시중지')).toBeInTheDocument())
    // 일시중지는 오늘 미체결 주문을 취소한다 — 아래 거래 목록도 다시 받는다
    await waitFor(() => expect(pathsOf(requests, 'GET', '/api/admin/trades').length).toBeGreaterThan(tradesBefore))
    expect(queryClient.getQueryState(logsKey)?.isInvalidated).toBe(true)
    expect(screen.getByRole('combobox', { name: '전략 선택' })).toHaveTextContent('INFINITE · TSLA')
    expect(screen.getByRole('button', { name: '전략 재개' })).toBeInTheDocument()
    // 성공하면 다이얼로그가 닫힌다
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('reports a failed strategy status toggle via the global toast only (no duplicate banner)', async () => {
    const user = userEvent.setup()
    setup({ 'PATCH /api/admin/accounts/{accountId}/strategies/{strategyId}/status': apiError(500, { detail: 'toggle failed' }) })

    renderWorkbench()

    await selectAccount(user)
    await pick(user, '전략 선택', 'INFINITE · TSLA')
    await user.click(screen.getByRole('button', { name: '전략 일시중지' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '일시중지' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('toggle failed'))
    expect(screen.queryByLabelText('조회 오류')).not.toBeInTheDocument()
  })

  it('선택한 사용자·계좌·전략이 서버 요청 파라미터로 실린다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    const lastTradeQuery = () => Object.fromEntries(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query)

    renderWorkbench({ period: { range: 'LAST_30_DAYS' } })

    await waitFor(() => expect(lastTradeQuery()).toEqual({ range: 'LAST_30_DAYS', size: '10' }))
    expect((await screen.findAllByText('TSLA'))[0]).toBeInTheDocument()

    await pick(user, '사용자 선택', '홍길동')
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: USER_1 }))

    await pick(user, '계좌 선택', '토스증권 · 홍길동 계좌 · 123-45****')
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: USER_1, accountId: ACCOUNT_1 }))

    await pick(user, '전략 선택', 'INFINITE · TSLA')
    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: USER_1, accountId: ACCOUNT_1, strategyId: STRATEGY_1 }))
  })

  it('다음 페이지가 있으면 더 보기로 커서를 이어 받는다', async () => {
    const user = userEvent.setup()
    const { requests } = setup({
      'GET /api/admin/trades': (req) => (req.query.get('cursor') === 'c1'
        ? page(trades.slice(1))
        : { items: trades.slice(0, 1), hasMore: true, nextCursor: 'c1' }) as never,
    })

    renderWorkbench()

    await screen.findAllByText('TSLA')
    await user.click(screen.getByRole('button', { name: '더 보기' }))

    expect((await screen.findAllByText('NVDA'))[0]).toBeInTheDocument()
    expect(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query.get('cursor')).toBe('c1')
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  })

  it('방향·상태는 사용자 선택 없이 서버 조건으로 실리고 전체로 되돌리면 빠진다', async () => {
    const user = userEvent.setup()
    const { requests } = setup()
    const lastTradeQuery = () => Object.fromEntries(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query)
    const labelOf = (category: 'orderDirections' | 'orderStatuses', code: string) => testMeta[category].find((i) => i.code === code)!.label

    renderWorkbench()
    await screen.findAllByText('TSLA')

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
    await screen.findAllByText('TSLA')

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
    setup({ 'GET /api/admin/users/{userId}/accounts': () => (accountCalls++ === 0 ? apiError(500) : accountsWith()) })

    renderWorkbench()

    await pick(user, '사용자 선택', '홍길동')
    await screen.findByLabelText('조회 오류')

    await pick(user, '사용자 선택', '김영희')

    await waitFor(() => expect(screen.queryByLabelText('조회 오류')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByRole('combobox', { name: '계좌 선택' })).not.toBeDisabled())
  })
  it('URL의 사용자·계좌·전략이 select와 거래 조회 요청에 반영되고, 예전 링크의 증권사 값은 무시한다', async () => {
    visit(`?user=${USER_1}&broker=TOSS&account=${ACCOUNT_1}&strategy=${STRATEGY_1}`)
    const { requests } = setup()
    const lastTradeQuery = () => Object.fromEntries(pathsOf(requests, 'GET', '/api/admin/trades').at(-1)!.query)

    renderWorkbench()

    await waitFor(() => expect(lastTradeQuery()).toMatchObject({ userId: USER_1, accountId: ACCOUNT_1, strategyId: STRATEGY_1 }))
    await waitFor(() => expect(screen.getByRole('combobox', { name: '사용자 선택' })).toHaveTextContent('홍길동'))
    await waitFor(() => expect(screen.getByRole('combobox', { name: '계좌 선택' })).toHaveTextContent('토스증권 · 홍길동 계좌 · 123-45****'))
    await waitFor(() => expect(screen.getByRole('combobox', { name: '전략 선택' })).toHaveTextContent('INFINITE · TSLA'))
    expect(screen.getByText('현재 전략 상태: 운영중')).toBeInTheDocument()
  })

  it('후보 목록 밖의 사용자가 URL로 들어와도 사용자 select가 비지 않는다', async () => {
    const outsider = '00000000-0000-4000-8000-0000000000ff'
    visit(`?user=${outsider}`)
    setup()

    renderWorkbench()

    await waitFor(() => expect(screen.getByRole('combobox', { name: '사용자 선택' })).toHaveTextContent(outsider))
  })

  it('형식이 틀린 id와 메타에 없는 값은 거래 조회 요청에 싣지 않는다', async () => {
    visit('?user=user-1&broker=NOPE&account=not-a-uuid&strategy=123&direction=SIDEWAYS&status=DONE')
    const { requests } = setup()

    renderWorkbench()

    await screen.findAllByText('TSLA')
    const queries = pathsOf(requests, 'GET', '/api/admin/trades').map((r) => Object.fromEntries(r.query))
    expect(queries.length).toBeGreaterThan(0)
    for (const query of queries) expect(query).toEqual({ size: '10' })
    expect(requests.some((r) => r.path.includes('/api/admin/users/user-1'))).toBe(false)
    expect(screen.getByRole('combobox', { name: '계좌 선택' })).toBeDisabled()
  })

  it('상위 필터를 바꾸면 하위 필터의 URL 값이 지워지고 방향·상태는 남는다', async () => {
    const user = userEvent.setup()
    visit(`?user=${USER_1}&account=${ACCOUNT_1}&strategy=${STRATEGY_1}&direction=SELL`)
    setup()

    renderWorkbench()
    await waitFor(() => expect(screen.getByRole('combobox', { name: '전략 선택' })).toHaveTextContent('INFINITE · TSLA'))

    await pick(user, '계좌 선택', '토스증권 · 홍길동 계좌 · 123-45****')
    await waitFor(() => expect(urlParams()).toEqual({ user: USER_1, account: ACCOUNT_1, direction: 'SELL' }))

    await pick(user, '사용자 선택', '김영희')
    await waitFor(() => expect(urlParams()).toEqual({ user: USER_2, direction: 'SELL' }))
  })

  it('종료 전략을 고르면 현재 상태만 보이고 재개 버튼이 없다', async () => {
    visit(`?user=${USER_1}&broker=TOSS&account=${ACCOUNT_1}&strategy=${STRATEGY_1}`)
    setup({ 'GET /api/admin/users/{userId}/accounts': accountsWith({ ...strategies[0], status: 'ARCHIVED' }) })

    renderWorkbench()

    expect(await screen.findByText(/^현재 전략 상태:/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '전략 재개' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '전략 일시중지' })).not.toBeInTheDocument()
  })

  it.each([[{ range: 'LAST_7_DAYS' as const }, '해당 기간에 거래 내역이 없습니다.'], [{ range: 'ALL' as const }, '거래 내역이 없습니다.']])('빈 문구는 걸린 기간을 밝힌다(%o)', async (period, message) => {
    mockApi({ 'GET /api/admin/trades': { items: [], hasMore: false }, 'GET /api/admin/users': { items: [], hasMore: false } })
    renderWorkbench({ period })
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('계좌를 받기 전이나 받지 못했을 때는 연결된 계좌가 없다고 하지 않는다', async () => {
    window.history.replaceState(null, '', `/admin/trades?user=${USER_1}`)
    let reply: (value: unknown) => void = () => {}
    mockApi({
      'GET /api/admin/users': { items: users, hasMore: false } as never,
      'GET /api/admin/trades': { items: [], hasMore: false } as never,
      'GET /api/admin/users/{userId}/accounts': (() => new Promise((resolve) => { reply = resolve })) as never,
    })
    renderApp(<AdminTradesWorkbench period={{}} />)
    await screen.findByRole('combobox', { name: '계좌 선택' })
    expect(screen.queryByText('선택한 사용자에 연결된 계좌가 없습니다.')).not.toBeInTheDocument()
    await waitFor(() => { reply({ items: [] }); expect(screen.getByText('선택한 사용자에 연결된 계좌가 없습니다.')).toBeInTheDocument() })
    window.history.replaceState(null, '', '/')
  })
})
