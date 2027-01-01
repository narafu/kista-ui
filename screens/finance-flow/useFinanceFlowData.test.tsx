import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'

import { useFinanceFlowData } from '@screens/finance-flow/useFinanceFlowData'

const { setPeriodMock, state } = vi.hoisted(() => ({
  setPeriodMock: vi.fn(),
  state: {
    userMonth: null as string | null,
    mode: 'monthly' as 'monthly' | 'yearly',
    latestDate: null as string | null,
    latestLoading: false,
  },
}))

vi.mock('@domains/finance/ui/FinancePeriodProvider', () => ({
  useFinancePeriod: () => ({
    userMonth: state.userMonth,
    mode: state.mode,
    setPeriod: setPeriodMock,
    setMonth: vi.fn(),
  }),
}))

vi.mock('@shared/lib/format/date', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/lib/format/date')>()),
  todayKst: () => '2026-09-11',
}))

// 카테고리 3종(타입별 쿼리)과 최신 거래 1건(자동 월 보정) 조회를 네트워크 경계에서 대신한다.
// 최신 거래 요청은 `GET /api/finance/transactions`뿐이라 requests로 "조회가 켜졌는가"를 본다.
function setup() {
  return mockApi({
    'GET /api/finance/categories': { items: [] } as never,
    'GET /api/finance/transactions': () => {
      if (state.latestLoading) return new Promise<never>(() => {})
      return { items: state.latestDate ? [{ transactionDate: state.latestDate }] : [], hasMore: false } as never
    },
  })
}

const latestRequests = (api: ReturnType<typeof mockApi>) => api.requests.filter((r) => r.path === '/api/finance/transactions')

function renderFlow(queryClient = createQueryClient()) {
  onTestFinished(() => queryClient.clear())
  return renderHook(() => useFinanceFlowData('INCOME'), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
}

// 최신 거래일 1건 조회 결과(오늘 기준 12개월 안에서 가장 늦은 거래일)
function seed(latest: string | null) {
  state.latestDate = latest
}

describe('useFinanceFlowData 기간 확정 대기', () => {
  beforeEach(() => {
    state.userMonth = null
    state.mode = 'monthly'
    state.latestDate = null
    state.latestLoading = true
  })

  it('사용자 미선택 월간 모드에서 최신 거래 조회 중이면 기간 미확정(집계 위젯 로딩)으로 본다', () => {
    setup()
    const { result } = renderFlow()
    expect(result.current.isPeriodPending).toBe(true)
  })

  it('사용자가 월을 골랐거나 연간 모드면 보정이 없어 기다리지 않는다', () => {
    setup()
    state.userMonth = '2026-08'
    expect(renderFlow().result.current.isPeriodPending).toBe(false)
    state.userMonth = null
    state.mode = 'yearly'
    expect(renderFlow().result.current.isPeriodPending).toBe(false)
  })
})

describe('useFinanceFlowData 자동 월 조정', () => {
  beforeEach(() => {
    setPeriodMock.mockClear()
    state.userMonth = null
    state.mode = 'monthly'
    state.latestDate = null
    state.latestLoading = false
  })

  it('사용자 미선택 + 오늘 달에 거래 없으면 데이터 있는 최근 월을 표시하되 프로바이더는 건드리지 않는다', async () => {
    setup()
    seed('2026-08-20')

    const { result } = renderFlow()

    await waitFor(() => expect(result.current.period.month).toBe('2026-08'))
    // 회귀 방어: 자동 조정이 setPeriod(프로바이더 userMonth)를 쓰면 재평가가 다시 봉인되고 탭 전환에도 남는다
    expect(setPeriodMock).not.toHaveBeenCalled()
  })

  it('한 번 보정된 달은 이후 최신 거래일이 바뀌어도(새 거래 등록 → 재조회) 유지한다', async () => {
    const api = setup()
    seed('2026-08-20')
    const { result, rerender } = renderFlow()
    await waitFor(() => expect(result.current.period.month).toBe('2026-08'))
    const before = latestRequests(api).length

    seed('2026-09-03')
    rerender()
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })

    expect(result.current.period.month).toBe('2026-08')
    expect(result.current.isPeriodPending).toBe(false)
    // autoMonth가 정해지면 조회가 꺼져 더 이상 최신 거래를 받지 않는다
    expect(latestRequests(api)).toHaveLength(before)
  })

  it('보정이 필요하면 첫 커밋 렌더부터 보정된 달이다(집계 위젯이 오늘 달로 먼저 조회하지 않음)', async () => {
    setup()
    seed('2026-08-20')

    // 집계 카드는 isPeriodPending이 false인 렌더에서만 집계를 조회한다 — 그런 렌더가 오늘 달(2026-09)이면 안 된다.
    const settledMonths: string[] = []
    const queryClient = createQueryClient()
    onTestFinished(() => queryClient.clear())
    const { result } = renderHook(
      () => {
        const data = useFinanceFlowData('INCOME')
        if (!data.isPeriodPending) settledMonths.push(data.period.month)
        return data
      },
      { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> },
    )

    await waitFor(() => expect(result.current.period.month).toBe('2026-08'))
    expect(settledMonths).not.toContain('2026-09')
  })

  it('오늘 달에 거래가 생기면 조정하지 않고 오늘 달을 표시한다', async () => {
    const api = setup()
    seed('2026-09-03')

    const { result } = renderFlow()

    await waitFor(() => expect(latestRequests(api)).toHaveLength(1))
    await waitFor(() => expect(result.current.isPeriodPending).toBe(false))
    expect(result.current.period.month).toBe('2026-09')
    expect(setPeriodMock).not.toHaveBeenCalled()
  })

  it('사용자가 고른 월(userMonth)은 그 달에 거래가 없어도 유지한다', async () => {
    setup()
    state.userMonth = '2026-08'
    seed('2026-09-03')

    const { result } = renderFlow()
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })

    expect(result.current.period.month).toBe('2026-08')
    expect(setPeriodMock).not.toHaveBeenCalled()
  })

  it('최근 월에 데이터가 생긴 뒤 새로 마운트하면 그 최근 월로 재평가한다(봉인 해제)', async () => {
    setup()
    seed('2026-08-20')
    const first = renderFlow()
    await waitFor(() => expect(first.result.current.period.month).toBe('2026-08'))
    first.unmount()

    seed('2026-09-04')
    const second = renderFlow()

    await waitFor(() => expect(second.result.current.isPeriodPending).toBe(false))
    expect(second.result.current.period.month).toBe('2026-09')
    expect(setPeriodMock).not.toHaveBeenCalled()
  })

  it('지난달을 보다가 이번 달 거래를 등록하고 돌아오면(같은 캐시) 이번 달을 보인다', async () => {
    setup()
    seed('2026-08-20')
    const queryClient = createQueryClient()
    const first = renderFlow(queryClient)
    await waitFor(() => expect(first.result.current.period.month).toBe('2026-08'))
    first.unmount()

    // 등록 mutation이 가계부 조회를 무효화한 뒤 화면이 다시 마운트된다 — 캐시에는 옛 최신 거래일이 남아 있다
    seed('2026-09-04')
    await queryClient.invalidateQueries()
    const second = renderFlow(queryClient)

    await waitFor(() => expect(second.result.current.isPeriodPending).toBe(false))
    expect(second.result.current.period.month).toBe('2026-09')
  })

  it('캐시가 오래됐을 뿐 바뀐 것이 없으면 재조회를 기다리지 않고 그 달을 바로 보인다(탭 이동)', async () => {
    setup()
    seed('2026-08-20')
    const queryClient = createQueryClient()
    const first = renderFlow(queryClient)
    await waitFor(() => expect(first.result.current.period.month).toBe('2026-08'))
    first.unmount()
    const latest = queryClient.getQueryCache().getAll().find((query) => query.queryKey[1] === '/api/finance/transactions')
    queryClient.setQueryData(latest!.queryKey, latest!.state.data, { updatedAt: 1 })

    const second = renderFlow(queryClient)

    expect(second.result.current.isPeriodPending).toBe(false)
    expect(second.result.current.period.month).toBe('2026-08')
  })

  it('이번 달을 보는 중 최신 거래를 다시 받아도 기간 미확정으로 돌아가지 않는다', async () => {
    const api = setup()
    seed('2026-09-03')
    const queryClient = createQueryClient()
    const pendings: boolean[] = []
    const { result } = renderHook(
      () => {
        const data = useFinanceFlowData('INCOME')
        pendings.push(data.isPeriodPending)
        return data
      },
      { wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> },
    )
    onTestFinished(() => queryClient.clear())
    await waitFor(() => expect(result.current.isPeriodPending).toBe(false))
    pendings.length = 0

    await act(async () => { await queryClient.invalidateQueries() })
    await waitFor(() => expect(latestRequests(api)).toHaveLength(2))

    expect(pendings).not.toContain(true)
  })

  it('자동 보정 조회는 월 미선택 월간 모드에서 오늘 기준 12개월 범위로 켜진다', async () => {
    const api = setup()
    renderFlow()
    await waitFor(() => expect(latestRequests(api)).toHaveLength(1))
    expect(Object.fromEntries(latestRequests(api)[0].query)).toMatchObject({ from: '2025-10-01', to: '2026-09-30', size: '1' })
  })

  it('월을 골랐으면 자동 보정 조회를 하지 않는다', async () => {
    const api = setup()
    state.userMonth = '2026-08'
    renderFlow()
    await waitFor(() => expect(api.requests.some((r) => r.path === '/api/finance/categories')).toBe(true))
    await act(async () => { await new Promise((r) => setTimeout(r, 20)) })
    expect(latestRequests(api)).toHaveLength(0)
  })
})
