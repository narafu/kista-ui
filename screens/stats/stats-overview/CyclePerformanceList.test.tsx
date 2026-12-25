import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { $api } from '@shared/api/client'
import type { Schema } from '@shared/lib/api-schema'
import { account } from '@domains/account/model/fixtures'
import { strategy } from '@domains/strategy/model/fixtures'
import { apiError, mockApi, type ApiHandlers, type ApiRequest } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { CyclePerformanceList } from './CyclePerformanceList'

// 삭제 다이얼로그는 종료된 전략 행의 자식 UI라 스텁으로 둔다 — 이 파일은 목록이 행에 무엇을 넘기는지만 본다
vi.mock('@domains/strategy/manage-strategy/useManageStrategyMutations', () => ({ useManageStrategyMutations: () => ({ remove: vi.fn(), isDeleting: false }) }))
vi.mock('@domains/strategy/manage-strategy/DeleteStrategyDialog', () => ({ DeleteStrategyDialog: ({ ticker, isArchived }: { ticker: string; isArchived?: boolean }) => <button>{`삭제-${ticker}-${String(isArchived)}`}</button> }))

type Cycle = Schema<'CyclePerformanceResponse'>
const cycle = (over: Partial<Cycle> = {}): Cycle => ({
  cycleId: 'c1', accountId: 'a1', strategyType: 'DCA', ticker: 'X', startDate: '2026-01-01', endDate: null,
  pnl: null, returnRate: null, currency: 'USD', ...over,
})

const ARCHIVED_KEY = $api.queryOptions('get', '/api/trading-cycles', { params: { query: { includeArchived: true } } }).queryKey

// 계좌·보관 포함 전략 목록·사이클 목록 모두 네트워크 경계(mockApi)로 채운다
function listsApi({ accounts = [], strategies = [], cycles = { items: [], hasMore: false }, ...over }: {
  accounts?: ReturnType<typeof account>[]
  strategies?: ReturnType<typeof strategy>[]
  cycles?: ApiHandlers['GET /api/stats/cycles']
} & ApiHandlers = {}) {
  return mockApi({
    'GET /api/accounts': { items: accounts },
    'GET /api/trading-cycles': { items: strategies },
    'GET /api/stats/cycles': cycles,
    ...over,
  })
}

// 사이클 목록 요청에 실린 조회 조건 — 화면이 고른 필터가 서버로 나간 모양이다
const cycleQueries = (requests: ApiRequest[]) => requests.filter((r) => r.path === '/api/stats/cycles').map((r) => Object.fromEntries(r.query))
const lastCycleQuery = (requests: ApiRequest[]) => cycleQueries(requests).at(-1)

// 목록 응답이 모두 들어올 때까지 기다린다 — "없음"을 단언하기 전에 쓴다
const settled = (queryClient: { isFetching: () => number }) => waitFor(() => expect(queryClient.isFetching()).toBe(0))

describe('CyclePerformanceList', () => {
  // 필터를 주소에 두므로 테스트마다 비운다
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('shows an error fallback instead of treating a failed request as empty cycle performance', async () => {
    const { requests } = listsApi({ cycles: apiError(500, { detail: 'x' }) })

    renderApp(<CyclePerformanceList />)

    expect(await screen.findByText('사이클 성과를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(lastCycleQuery(requests)).toEqual({ status: 'ACTIVE', size: '10' })
    expect(screen.queryByText('사이클 내역이 없습니다.')).not.toBeInTheDocument()
  })

  it('placeholder(이전 조건 목록) 동안에는 "갱신 중"을 표시한다', async () => {
    const user = userEvent.setup()
    // 조건을 바꾼 두 번째 조회는 끝나지 않게 둬 이전 목록이 placeholder로 남는다
    listsApi({ cycles: (req) => (req.query.has('status') ? { items: [], hasMore: false } : new Promise<never>(() => {})) })

    renderApp(<CyclePerformanceList />)
    expect(await screen.findByText('진행 중인 사이클이 없습니다.')).toBeInTheDocument()

    await user.click(screen.getByRole('combobox', { name: '상태' }))
    await user.click(await screen.findByRole('option', { name: '전체 상태' }))

    expect(await screen.findByRole('status', { name: '갱신 중' })).toHaveTextContent('갱신 중')
  })

  it('손익 금액은 행의 계좌 통화 단위로 보여준다', async () => {
    listsApi({ cycles: { items: [cycle({ cycleId: 'krw-1', pnl: 1200, currency: 'KRW' })], hasMore: false } })

    renderApp(<CyclePerformanceList />)

    expect((await screen.findAllByText('+1,200원')).length).toBeGreaterThan(0)
  })

  it('전략 뱃지 앞에 계좌 닉네임 뱃지를 표시한다', async () => {
    listsApi({
      accounts: [account({ id: 'account-1', nickname: '메인계좌' })],
      cycles: { items: [cycle({ cycleId: 'cycle-1', accountId: 'account-1', strategyType: 'INFINITE', ticker: 'SOXL' })], hasMore: false },
    })

    renderApp(<CyclePerformanceList />)

    expect((await screen.findAllByText('메인계좌')).length).toBeGreaterThan(0)
  })

  it('선택한 종목을 필터로 넘기고, 종목이 선택지에서 사라지면 전체로 되돌린다', async () => {
    const user = userEvent.setup()
    const { requests } = listsApi({
      strategies: [strategy({ ticker: 'SOXL' }), strategy({ id: 's2', ticker: 'TQQQ' }), strategy({ id: 's3', ticker: 'SOXL' })],
      // 조건마다 손익이 다른 행을 줘 어느 조건의 목록이 화면에 있는지 구별한다(전체 +$456, SOXL +$123)
      cycles: (req) => ({ items: [req.query.get('ticker') === 'SOXL' ? cycle({ ticker: 'SOXL', pnl: 123, returnRate: 0.1 }) : cycle({ cycleId: 'all', ticker: 'ALL', pnl: 456, returnRate: 0.1 })], hasMore: false }),
    })

    const { queryClient } = renderApp(<CyclePerformanceList typeFilter="VR" />)

    await user.click(screen.getByRole('combobox', { name: '종목' }))
    await user.click(await screen.findByRole('option', { name: 'SOXL' }))

    await waitFor(() => expect(lastCycleQuery(requests)).toEqual({ type: 'VR', ticker: 'SOXL', status: 'ACTIVE', size: '10' }))
    expect((await screen.findAllByText('+$123.00')).length).toBeGreaterThan(0)

    // 선택한 종목의 전략이 삭제돼 보관 포함 목록에서 사라진 상황
    await act(async () => {
      queryClient.setQueryData(ARCHIVED_KEY, { items: [strategy({ ticker: 'TQQQ' })] })
    })

    // 전체로 되돌린 조건은 이미 받아 둔 첫 조회와 같은 키라 새 요청 없이 그 목록(전체 응답의 행)으로 돌아간다
    expect((await screen.findAllByText('+$456.00')).length).toBeGreaterThan(0)
    expect(screen.queryByText('+$123.00')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '종목' })).toHaveTextContent('전체 종목')
  })

  it('상태 기본값은 진행 중이고, 전체 상태를 고르면 status 없이 조회한다', async () => {
    const user = userEvent.setup()
    const { requests } = listsApi()

    renderApp(<CyclePerformanceList />)

    expect(screen.getByRole('combobox', { name: '상태' })).toHaveTextContent('진행 중')
    await user.click(screen.getByRole('combobox', { name: '상태' }))
    await user.click(await screen.findByRole('option', { name: '전체 상태' }))

    await waitFor(() => expect(lastCycleQuery(requests)).toEqual({ size: '10' }))
    expect(await screen.findByText('사이클 내역이 없습니다.')).toBeInTheDocument()
  })

  it('더 있으면 "더 보기"로 다음 커서를 받고, 없으면 버튼을 그리지 않는다', async () => {
    const user = userEvent.setup()
    const { requests } = listsApi({
      cycles: (req) => (req.query.get('cursor')
        ? { items: [cycle({ cycleId: 'c2' })], hasMore: false }
        : { items: [cycle()], hasMore: true, nextCursor: 'next-1' }),
    })

    renderApp(<CyclePerformanceList />)

    await user.click(await screen.findByRole('button', { name: '더 보기' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument())
    expect(cycleQueries(requests).filter((q) => q.cursor === 'next-1')).toHaveLength(1)
  })

  it('반올림하면 0이 되는 손실은 음수 색 없이 "$0.00"으로 보여준다', async () => {
    listsApi({
      accounts: [account({ id: 'a1', nickname: '주식계좌' })],
      cycles: { items: [cycle({ pnl: -0.004, returnRate: 0 })], hasMore: false },
    })

    renderApp(<CyclePerformanceList />)

    // 데스크톱 표 + 모바일 행 각각 1개
    const zeros = await screen.findAllByText('$0.00')
    expect(zeros).toHaveLength(2)
    for (const el of zeros) expect(el.closest('.text-neg')).toBeNull()
  })

  it('종료된 전략만 "종료된 전략" 섹션에 종목·유형·계좌와 삭제 버튼으로 보여 준다', async () => {
    listsApi({
      accounts: [account({ id: 'account-1', nickname: '메인' })],
      strategies: [
        strategy({ id: 's1', accountId: 'account-1', type: 'INFINITE', status: 'ARCHIVED', ticker: 'SOXL' }),
        strategy({ id: 's2', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'TQQQ' }),
      ],
    })

    renderApp(<CyclePerformanceList />)

    expect(await screen.findByRole('heading', { name: '종료된 전략' })).toBeInTheDocument()
    expect(screen.getByText('삭제-SOXL-true')).toBeInTheDocument()
    expect(screen.queryByText('삭제-TQQQ-true')).not.toBeInTheDocument()
  })

  it('종료된 전략이 없으면 섹션을 그리지 않는다', async () => {
    listsApi()

    const { queryClient } = renderApp(<CyclePerformanceList />)
    await settled(queryClient)

    expect(screen.queryByRole('heading', { name: '종료된 전략' })).not.toBeInTheDocument()
  })

  it('주소의 상태·계좌·종목으로 조회하고, 고른 값은 주소에 남긴다(기본값은 지운다)', async () => {
    const user = userEvent.setup()
    const id = '11111111-1111-4111-8111-111111111111'
    window.history.replaceState(null, '', `/stats?cycStatus=CLOSED&cycAccount=${id}&cycTicker=SOXL`)
    const { requests } = listsApi({ accounts: [account({ id, nickname: '주계좌' })], strategies: [strategy({ ticker: 'SOXL' })] })

    const { queryClient } = renderApp(<CyclePerformanceList />)
    await settled(queryClient)
    expect(lastCycleQuery(requests)).toEqual({ status: 'CLOSED', accountId: id, ticker: 'SOXL', size: '10' })

    await user.click(screen.getByRole('combobox', { name: '상태' }))
    await user.click(await screen.findByRole('option', { name: '진행 중' }))
    expect(window.location.search).toBe(`?cycAccount=${id}&cycTicker=SOXL`)
  })

  it('모르는 상태와 형식이 아닌 계좌는 기본값으로 읽는다', async () => {
    window.history.replaceState(null, '', '/stats?cycStatus=x&cycAccount=x')
    const { requests } = listsApi()

    const { queryClient } = renderApp(<CyclePerformanceList />)
    await settled(queryClient)
    expect(cycleQueries(requests)).toEqual([{ status: 'ACTIVE', size: '10' }])
  })

  it.each([
    ['?cycStatus=ALL', undefined, '사이클 내역이 없습니다.'],
    ['?cycStatus=ALL', 'DCA', '조건에 맞는 사이클이 없습니다.'],
    ['', 'DCA', '조건에 맞는 사이클이 없습니다.'],
  ])('빈 목록 문구는 걸린 조건을 말한다(%s, 유형 %s)', async (search, typeFilter, message) => {
    window.history.replaceState(null, '', `/stats${search}`)
    listsApi()
    renderApp(<CyclePerformanceList typeFilter={typeFilter} />)
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('선택지 조회가 실패하면 고를 수 없는 계좌·종목은 전체로 읽는다', async () => {
    window.history.replaceState(null, '', '/stats?cycAccount=11111111-1111-4111-8111-111111111111&cycTicker=ZZZ')
    const { requests } = listsApi({ 'GET /api/accounts': apiError(400), 'GET /api/trading-cycles': apiError(400) })
    renderApp(<CyclePerformanceList />)
    await waitFor(() => expect(lastCycleQuery(requests)).toEqual({ status: 'ACTIVE', size: '10' }))
  })
})
