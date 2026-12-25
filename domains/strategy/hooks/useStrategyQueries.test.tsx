import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import type { Strategy } from '../model/types'
import { vrSummary } from '../model/fixtures'
import {
  useArchiveStrategyMutation,
  useCreateStrategyMutation,
  useDeleteStrategyMutation,
  useInjectCapitalMutation,
  usePauseStrategyMutation,
  useReconfigureDcaMutation,
  useReconfigureVrMutation,
  useResumeStrategyMutation,
  useUpdateStrategyMutation,
  useWithdrawCapitalMutation,
} from './useStrategyMutations'
import { useDcaExecutionsQuery } from './useStrategyQueries'

const strategyA = {
  id: 'strategy-a', accountId: 'account-1', type: 'INFINITE', status: 'ACTIVE', ticker: 'MAGX', cycleAutoStart: true, cycleReinvestPercent: 100,
  initialDeposit: 1000, divisionCount: 20, isReverseMode: false, cycleInProgress: true, allowedActions: [], blockedActions: [],
} as Strategy
const strategyB = { ...strategyA, id: 'strategy-b', ticker: 'TQQQ' } as Strategy
const strategyOther = { ...strategyA, id: 'strategy-other', accountId: 'account-2', ticker: 'SOXL' } as Strategy

const allKey = $api.queryOptions('get', '/api/trading-cycles').queryKey
const archivedKey = $api.queryOptions('get', '/api/trading-cycles', { params: { query: { includeArchived: true } } }).queryKey
const accountKey = (accountId: string) =>
  $api.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId } } }).queryKey
const detailKey = (id: string) => $api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id } } }).queryKey

function setup() {
  const queryClient = createQueryClient()
  const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  return { queryClient, wrapper }
}

const itemsOf = (queryClient: QueryClient, key: readonly unknown[]) => queryClient.getQueryData<{ items: Strategy[] }>(key)?.items
const seed = (queryClient: QueryClient, key: readonly unknown[], items: Strategy[]) => queryClient.setQueryData(key, { items })
const seedLists = (queryClient: QueryClient, items: Strategy[]) => {
  seed(queryClient, allKey, items)
  seed(queryClient, accountKey('account-1'), items)
}
const idVars = (id: string) => ({ params: { path: { id } } })
const body = {} as never

describe('strategy mutations', () => {
  it('등록 응답을 전체·계좌별 목록과 단건 캐시에 넣고 다른 계좌 목록에는 끼지 않는다', async () => {
    const { requests } = mockApi({ 'POST /api/accounts/{accountId}/trading-cycles': strategyB as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA])
    seed(queryClient, accountKey('account-2'), [strategyOther])

    const { result } = renderHook(() => useCreateStrategyMutation(), { wrapper })
    await result.current.mutateAsync({ params: { path: { accountId: 'account-1' } }, body: { type: 'INFINITE', cycleAutoStart: true, cycleReinvestPercent: 100 } as never })

    expect(requests[0]).toMatchObject({ path: '/api/accounts/account-1/trading-cycles', body: { type: 'INFINITE', cycleAutoStart: true, cycleReinvestPercent: 100 } })
    expect(itemsOf(queryClient, allKey)).toEqual([strategyA, strategyB])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([strategyA, strategyB])
    expect(itemsOf(queryClient, accountKey('account-2'))).toEqual([strategyOther])
    expect(queryClient.getQueryData(detailKey(strategyB.id))).toEqual(strategyB)
  })

  it('수정 응답으로 전체·계좌별 목록을 바꾼다', async () => {
    const saved = { ...strategyA, ticker: 'SOXL' }
    mockApi({ 'PUT /api/trading-cycles/{id}': saved as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA, strategyB])

    const { result } = renderHook(() => useUpdateStrategyMutation(), { wrapper })
    await result.current.mutateAsync({ ...idVars(strategyA.id), body: { ticker: 'SOXL' } as never })

    expect(itemsOf(queryClient, allKey)).toEqual([saved, strategyB])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([saved, strategyB])
  })

  it('pause·resume은 두 목록의 상태를 바꾼다', async () => {
    mockApi({ 'PATCH /api/trading-cycles/{id}/pause': undefined as never, 'PATCH /api/trading-cycles/{id}/resume': undefined as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA])

    const { result } = renderHook(() => ({ pause: usePauseStrategyMutation(), resume: useResumeStrategyMutation() }), { wrapper })
    await result.current.pause.mutateAsync(idVars(strategyA.id))
    const paused = { ...strategyA, status: 'PAUSED' }
    expect(itemsOf(queryClient, allKey)).toEqual([paused])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([paused])

    await result.current.resume.mutateAsync(idVars(strategyA.id))
    expect(itemsOf(queryClient, allKey)).toEqual([strategyA])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([strategyA])
  })

  // 종료된 사이클의 재개는 서버가 새 사이클을 연다 — 상태만 바꾸면 버튼 판정·사이클 값이 옛것으로 남는다
  it('재개하면 상세와 목록을 다시 받아 새 사이클 값을 보인다', async () => {
    mockApi({
      'PATCH /api/trading-cycles/{id}/resume': undefined as never,
    })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [{ ...strategyA, status: 'PAUSED' }])
    queryClient.setQueryData(detailKey(strategyA.id), { ...strategyA, status: 'PAUSED' })

    const { result } = renderHook(() => useResumeStrategyMutation(), { wrapper })
    await result.current.mutateAsync(idVars(strategyA.id))

    for (const key of [detailKey(strategyA.id), allKey, accountKey('account-1')]) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
  })

  it('종료하면 두 목록에서 빼고 종료 포함 목록은 그대로 두되 다시 받도록 표시한다', async () => {
    mockApi({ 'PATCH /api/trading-cycles/{id}/archive': undefined as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA, strategyB])
    seed(queryClient, archivedKey, [strategyA, strategyB])

    const { result } = renderHook(() => useArchiveStrategyMutation(), { wrapper })
    await result.current.mutateAsync(idVars(strategyA.id))

    expect(itemsOf(queryClient, allKey)).toEqual([strategyB])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([strategyB])
    expect(itemsOf(queryClient, archivedKey)).toEqual([strategyA, strategyB])
    expect(queryClient.getQueryState(archivedKey)?.isInvalidated).toBe(true)
  })

  it('삭제하면 두 목록과 보관 포함 목록에서 즉시 빼고 단건을 지운다', async () => {
    mockApi({ 'DELETE /api/trading-cycles/{id}': undefined as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA, strategyB])
    seed(queryClient, archivedKey, [strategyA, strategyB])
    queryClient.setQueryData(detailKey(strategyA.id), strategyA)

    const { result } = renderHook(() => useDeleteStrategyMutation(), { wrapper })
    await result.current.mutateAsync(idVars(strategyA.id))

    expect(itemsOf(queryClient, allKey)).toEqual([strategyB])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([strategyB])
    expect(itemsOf(queryClient, archivedKey)).toEqual([strategyB])
    expect(queryClient.getQueryData(detailKey(strategyA.id))).toBeUndefined()
  })

  it('저장하면 보관 포함 목록과 종속 조회는 무효화하고 시드 미리보기는 건드리지 않는다', async () => {
    mockApi({ 'PUT /api/trading-cycles/{id}': strategyA as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA])
    seed(queryClient, archivedKey, [strategyA])
    const dependent = [
      ['get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategyA.id } } }],
      ['get', '/api/accounts/{accountId}/portfolio', { params: { path: { accountId: 'account-1' } } }],
      ['get', '/api/accounts/{accountId}/ledger-totals', { params: { path: { accountId: 'account-1' } } }],
      ['get', '/api/stats/summary', undefined],
    ]
    const seedPreviewKey = ['get', '/api/accounts/{accountId}/strategy-seed-preview', { params: { path: { accountId: 'account-1' }, query: { type: 'DCA' } } }]
    for (const key of [...dependent, seedPreviewKey]) queryClient.setQueryData(key, {})

    const { result } = renderHook(() => useUpdateStrategyMutation(), { wrapper })
    await result.current.mutateAsync({ ...idVars(strategyA.id), body })

    expect(queryClient.getQueryState(archivedKey)?.isInvalidated).toBe(true)
    for (const key of dependent) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(seedPreviewKey)?.isInvalidated).toBe(false)
  })

  it.each([
    ['종료', 'PATCH /api/trading-cycles/{id}/archive', useArchiveStrategyMutation],
    ['삭제', 'DELETE /api/trading-cycles/{id}', useDeleteStrategyMutation],
    ['일시중지', 'PATCH /api/trading-cycles/{id}/pause', usePauseStrategyMutation],
    ['재개', 'PATCH /api/trading-cycles/{id}/resume', useResumeStrategyMutation],
  ] as const)('%s가 실패하면 상세·목록·주문 조회를 다시 받게 하고 통계는 건드리지 않는다', async (_name, route, useMutationHook) => {
    mockApi({ [route]: apiError(409, { detail: '주문을 취소하지 못했습니다' }) })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA])
    seed(queryClient, archivedKey, [strategyA])
    queryClient.setQueryData(detailKey(strategyA.id), strategyA)
    const previewKey = $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategyA.id } } }).queryKey
    const ordersKey = ['get', '/api/trading-cycles/{id}/orders', { params: { path: { id: strategyA.id } } }]
    const statsKey = ['get', '/api/stats/summary', undefined]
    for (const key of [previewKey, ordersKey, statsKey]) queryClient.setQueryData(key as readonly unknown[], {})

    const { result } = renderHook(() => useMutationHook(), { wrapper })
    await expect(result.current.mutateAsync(idVars(strategyA.id))).rejects.toThrow()

    for (const key of [detailKey(strategyA.id), allKey, accountKey('account-1'), archivedKey, previewKey, ordersKey]) {
      expect(queryClient.getQueryState(key as readonly unknown[])?.isInvalidated).toBe(true)
    }
    expect(queryClient.getQueryState(statsKey)?.isInvalidated).toBe(false)
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
  })

  it('목록 캐시가 없으면 전체·계좌별 목록을 받아 채운 뒤에야 onSaved가 돈다', async () => {
    let resolveAll!: () => void
    const allGate = new Promise<void>((resolve) => { resolveAll = resolve })
    const { requests } = mockApi({
      'POST /api/accounts/{accountId}/trading-cycles': strategyB as never,
      'GET /api/trading-cycles': async () => { await allGate; return { items: [strategyA, strategyB, strategyOther] } as never },
      'GET /api/accounts/{accountId}/trading-cycles': { items: [strategyA, strategyB] } as never,
    })
    const { queryClient, wrapper } = setup()
    const onSaved = vi.fn()

    const { result } = renderHook(() => useCreateStrategyMutation(onSaved), { wrapper })
    const done = result.current.mutateAsync({ params: { path: { accountId: 'account-1' } }, body })

    await waitFor(() => expect(requests.map((r) => r.path)).toContain('/api/trading-cycles'))
    expect(onSaved).not.toHaveBeenCalled()
    resolveAll()
    await done

    expect(itemsOf(queryClient, allKey)).toEqual([strategyA, strategyB, strategyOther])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([strategyA, strategyB])
    expect(queryClient.getQueryData(detailKey(strategyB.id))).toEqual(strategyB)
    expect(onSaved).toHaveBeenCalledWith(strategyB)
  })

  it('목록 캐시가 없는 상태 변경·삭제도 전체 목록을 받아 채운다', async () => {
    mockApi({
      'PATCH /api/trading-cycles/{id}/pause': undefined as never,
      'DELETE /api/trading-cycles/{id}': undefined as never,
      'GET /api/trading-cycles': { items: [strategyB, strategyOther] } as never,
      'GET /api/accounts/{accountId}/trading-cycles': { items: [strategyB] } as never,
    })
    const { queryClient, wrapper } = setup()
    // 계좌를 알아야 목록을 채운다 — 단건 캐시에서 찾는다
    queryClient.setQueryData(detailKey(strategyA.id), strategyA)

    const { result } = renderHook(() => ({ pause: usePauseStrategyMutation(), remove: useDeleteStrategyMutation() }), { wrapper })
    await result.current.pause.mutateAsync(idVars(strategyA.id))
    expect(queryClient.getQueryData<Strategy>(detailKey(strategyA.id))?.status).toBe('PAUSED')
    expect(itemsOf(queryClient, allKey)).toEqual([strategyB, strategyOther])

    await result.current.remove.mutateAsync(idVars(strategyA.id))
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([strategyB])
    expect(queryClient.getQueryData(detailKey(strategyA.id))).toBeUndefined()
  })

  it('VR 재설정은 캐시를 갱신하고 성공 토스트·onSaved를 부른다', async () => {
    const reconfigured: Strategy = { ...strategyA, vr: vrSummary({ value: 5000 }) }
    mockApi({ 'PUT /api/trading-cycles/{id}/vr-config': reconfigured as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA, strategyB])
    const onSaved = vi.fn()

    const { result } = renderHook(() => useReconfigureVrMutation(onSaved), { wrapper })
    await result.current.mutateAsync({ ...idVars(strategyA.id), body })

    expect(itemsOf(queryClient, allKey)).toEqual([reconfigured, strategyB])
    expect(itemsOf(queryClient, accountKey('account-1'))).toEqual([reconfigured, strategyB])
    expect(queryClient.getQueryData(detailKey(strategyA.id))).toEqual(reconfigured)
    expect(toast.success).toHaveBeenCalledWith('VR 전략을 재설정했습니다')
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it.each([
    ['투자금 추가', () => useInjectCapitalMutation(), 'POST /api/trading-cycles/{id}/capital-injection', '투자금을 추가했습니다'],
    ['투자금 인출', () => useWithdrawCapitalMutation(), 'POST /api/trading-cycles/{id}/capital-withdrawal', '투자금을 인출했습니다'],
  ] as const)('%s 성공은 hook이 토스트를 띄운다', async (_name, useHook, key, message) => {
    mockApi({ [key]: strategyA } as never)
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA])

    const { result } = renderHook(useHook as () => { mutateAsync: (v: never) => Promise<unknown> }, { wrapper })
    await result.current.mutateAsync({ ...idVars(strategyA.id), body } as never)

    expect(toast.success).toHaveBeenCalledWith(message)
  })

  it('DCA 재설정은 전략 id 경로로 보내 캐시를 갱신하고 onSaved를 부른다', async () => {
    const reconfigured = { ...strategyA, type: 'DCA' } as Strategy
    const { requests } = mockApi({ 'PUT /api/trading-cycles/{id}/dca-config': reconfigured as never })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA, strategyB])
    const onSaved = vi.fn()
    const dcaBody = { rules: [{ direction: 'BUY', frequency: 'DAILY' }] } as never

    const { result } = renderHook(() => useReconfigureDcaMutation(onSaved), { wrapper })
    await result.current.mutateAsync({ ...idVars(strategyA.id), body: dcaBody })

    expect(requests[0]).toMatchObject({ path: '/api/trading-cycles/strategy-a/dca-config', body: dcaBody })
    expect(queryClient.getQueryData(detailKey(strategyA.id))).toEqual(reconfigured)
    expect(itemsOf(queryClient, allKey)).toEqual([reconfigured, strategyB])
    expect(onSaved).toHaveBeenCalledOnce()
  })

  it('DCA 재설정이 실패하면 서버 detail을 토스트로 띄우고 onSaved·캐시 갱신은 하지 않는다', async () => {
    mockApi({ 'PUT /api/trading-cycles/{id}/dca-config': () => apiError(400, { detail: '조건이 올바르지 않습니다' }) })
    const { queryClient, wrapper } = setup()
    seedLists(queryClient, [strategyA, strategyB])
    const onSaved = vi.fn()

    const { result } = renderHook(() => useReconfigureDcaMutation(onSaved), { wrapper })
    await expect(result.current.mutateAsync({ ...idVars(strategyA.id), body })).rejects.toThrow()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('조건이 올바르지 않습니다'))
    expect(onSaved).not.toHaveBeenCalled()
    expect(itemsOf(queryClient, allKey)).toEqual([strategyA, strategyB])
  })

  it('서버 detail이 없으면 기본 문구로 토스트를 띄운다', async () => {
    mockApi({ 'PUT /api/trading-cycles/{id}/dca-config': () => apiError(500) })
    const { wrapper } = setup()

    const { result } = renderHook(() => useReconfigureDcaMutation(), { wrapper })
    await expect(result.current.mutateAsync({ ...idVars(strategyA.id), body })).rejects.toThrow()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('요청을 처리하지 못했습니다.'))
  })

  it.each([
    ['수정(예수금 newSeed)', () => useUpdateStrategyMutation(), 'PUT /api/trading-cycles/{id}'],
    ['투자금 추가', () => useInjectCapitalMutation(), 'POST /api/trading-cycles/{id}/capital-injection'],
    ['투자금 인출', () => useWithdrawCapitalMutation(), 'POST /api/trading-cycles/{id}/capital-withdrawal'],
  ] as const)('%s이 400으로 거절되면 서버 detail을 토스트 한 번으로 그대로 보여 준다', async (_name, useHook, key) => {
    const detail = '오늘 마감 리포트가 끝나기 전에는 예수금을 수정할 수 없습니다.'
    mockApi({ [key]: () => apiError(400, { detail }) } as never)
    const { wrapper } = setup()

    const { result } = renderHook(useHook as () => { mutateAsync: (v: never) => Promise<unknown> }, { wrapper })
    await expect(result.current.mutateAsync({ ...idVars(strategyA.id), body } as never)).rejects.toThrow()

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(detail))
    expect(toast.error).toHaveBeenCalledOnce()
  })
})

describe('useDcaExecutionsQuery', () => {
  it('더 보기는 받은 커서를 싣고 페이지를 이어 붙인다', async () => {
    const { requests } = mockApi({
      'GET /api/trading-cycles/{id}/dca-executions': (req) =>
        (req.query.get('cursor') ? { items: ['b'], hasMore: false } : { items: ['a'], nextCursor: 'c1', hasMore: true }) as never,
    })
    const { wrapper } = setup()
    const { result } = renderHook(() => useDcaExecutionsQuery('s1', { size: 20 }), { wrapper })
    await waitFor(() => expect(result.current.items).toEqual(['a']))
    expect(result.current.hasNextPage).toBe(true)

    await act(async () => { await result.current.fetchNextPage() })

    expect(requests.map((r) => [r.params.id, r.query.get('size'), r.query.get('cursor')])).toEqual([['s1', '20', null], ['s1', '20', 'c1']])
    expect(result.current.items).toEqual(['a', 'b'])
    expect(result.current.hasNextPage).toBe(false)
  })

  it('필터가 바뀌면 키가 분리돼 첫 페이지부터 새로 호출하고 필터를 쿼리로 보낸다', async () => {
    const { requests } = mockApi({ 'GET /api/trading-cycles/{id}/dca-executions': { items: [], hasMore: false } as never })
    const { queryClient, wrapper } = setup()
    const { result, rerender } = renderHook(
      ({ direction }: { direction?: string }) => useDcaExecutionsQuery('s1', { size: 10, direction }),
      { wrapper, initialProps: {} as { direction?: string } },
    )
    await waitFor(() => expect(result.current.isLoading).toBe(false))

    rerender({ direction: 'SELL' })

    await waitFor(() => expect(requests.at(-1)?.query.get('direction')).toBe('SELL'))
    expect(requests.at(-1)?.query.get('cursor')).toBeNull()
    expect(queryClient.getQueryCache().findAll({ queryKey: ['get', '/api/trading-cycles/{id}/dca-executions'] })).toHaveLength(2)
  })
})
