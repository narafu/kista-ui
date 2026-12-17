import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import type { Strategy } from '@domains/strategy/model/types'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { useManageStrategyMutations } from './useManageStrategyMutations'

const strategy: Strategy = {
  id: 'strategy-1',
  accountId: 'account-1',
  type: 'INFINITE',
  status: 'ACTIVE',
  ticker: 'MAGX',
  cycleAutoStart: true, cycleReinvestPercent: 100,
  initialDeposit: 1000,
  divisionCount: 20,
  isReverseMode: false,
  cycleInProgress: true,
  allowedActions: [],
  blockedActions: [],
}

const PREVIEW_KEY = ['get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategy.id } } }]
const STATS_KEY = ['get', '/api/stats/summary', { params: { query: { currency: 'USD' } } }]
const TOTALS_KEY = ['get', '/api/accounts/{accountId}/ledger-totals', { params: { path: { accountId: strategy.accountId } } }]
const HISTORY_KEY = ['get', '/api/accounts/{accountId}/cycle-history', { params: { path: { accountId: strategy.accountId } } }]

const OK = {
  'PATCH /api/trading-cycles/{id}/pause': undefined,
  'PATCH /api/trading-cycles/{id}/resume': undefined,
  'PATCH /api/trading-cycles/{id}/archive': undefined,
  'DELETE /api/trading-cycles/{id}': undefined,
} as never

function setup(handlers: Parameters<typeof mockApi>[0] = {}, options?: Parameters<typeof useManageStrategyMutations>[0]) {
  const api = mockApi({ ...(OK as object), ...handlers })
  const queryClient = createQueryClient()
  for (const key of [PREVIEW_KEY, STATS_KEY, TOTALS_KEY, HISTORY_KEY]) queryClient.setQueryData(key, {})
  const view = renderHook(() => useManageStrategyMutations(options), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
  return { ...api, queryClient, ...view }
}

describe('useManageStrategyMutations', () => {
  it.each([
    ['pause', 'pause', '전략을 일시중지했습니다'],
    ['resume', 'resume', '전략을 재개했습니다'],
  ] as const)('%s 성공: 전략 id 경로로 요청하고 성공 토스트를 띄우며 종속 조회를 무효화한다', async (action, path, message) => {
    const { result, queryClient, requests } = setup()
    act(() => result.current[action](strategy))

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(message))
    expect(requests[0]).toMatchObject({ method: 'PATCH', path: `/api/trading-cycles/strategy-1/${path}` })
    for (const key of [PREVIEW_KEY, STATS_KEY, TOTALS_KEY, HISTORY_KEY]) {
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    }
  })

  it('archive 성공: 토스트·무효화 뒤 onArchived를 부른다', async () => {
    const onArchived = vi.fn()
    const { result, queryClient } = setup({}, { onArchived })
    act(() => result.current.archive(strategy))

    await waitFor(() => expect(onArchived).toHaveBeenCalledOnce())
    expect(toast.success).toHaveBeenCalledWith('전략을 종료했습니다')
    expect(queryClient.getQueryState(STATS_KEY)?.isInvalidated).toBe(true)
  })

  it('delete 성공: 종속 조회 무효화가 끝난 뒤에야 onDeleted를 부른다', async () => {
    const onDeleted = vi.fn()
    const { result, queryClient } = setup({}, { onDeleted })
    // 무효화 시점에 이미 onDeleted가 불렸는지 기록한다
    let calledBeforeInvalidated: boolean | undefined
    const original = queryClient.invalidateQueries.bind(queryClient)
    vi.spyOn(queryClient, 'invalidateQueries').mockImplementation(async (...args) => {
      calledBeforeInvalidated ??= onDeleted.mock.calls.length > 0
      return original(...args)
    })
    act(() => result.current.remove(strategy))

    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce())
    expect(calledBeforeInvalidated).toBe(false)
    expect(toast.success).toHaveBeenCalledWith('전략을 삭제했습니다')
    expect(queryClient.getQueryState(PREVIEW_KEY)?.isInvalidated).toBe(true)
  })

  it.each([
    ['resume', 'PATCH /api/trading-cycles/{id}/resume', '남은 원장($3.00)이 1주 가격($10.00)보다 작아 재개할 수 없습니다.'],
    ['archive', 'PATCH /api/trading-cycles/{id}/archive', '오늘 접수된 주문이 마감 반영된 뒤 종료할 수 있습니다.'],
  ] as const)('%s가 400으로 거절되면 서버 detail을 전역 토스트 한 번으로 보이고 성공 처리하지 않는다', async (action, key, detail) => {
    const onArchived = vi.fn()
    const { result } = setup({ [key]: apiError(400, { detail }) }, { onArchived })
    act(() => result.current[action](strategy))

    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
    expect(toast.error).toHaveBeenCalledWith(detail)
    expect(toast.success).not.toHaveBeenCalled()
    expect(onArchived).not.toHaveBeenCalled()
  })
})
