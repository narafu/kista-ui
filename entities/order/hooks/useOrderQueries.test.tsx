import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useStrategyOrderPreviewQuery, useStrategyOrdersQuery } from './useOrderQueries'
import { orderKeys } from '../model/queryKeys'

const { useQueryMock, useCursorMock, listStrategyOrdersMock } = vi.hoisted(() => ({
  useQueryMock: vi.fn(),
  useCursorMock: vi.fn(),
  listStrategyOrdersMock: vi.fn(),
}))

vi.mock('@shared/lib/query', () => ({ useCursorInfiniteQuery: useCursorMock }))

vi.mock('@tanstack/react-query', () => ({
  useQuery: useQueryMock,
  useMutation: vi.fn(),
  useQueryClient: vi.fn(),
  queryOptions: (options: unknown) => options,
}))

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}))

vi.mock('../api', () => ({
  getStrategyOrdersPreview: vi.fn(),
  cancelAllOrders: vi.fn(),
  cancelOneOrder: vi.fn(),
  listStrategyOrders: listStrategyOrdersMock,
}))

describe('useStrategyOrderPreviewQuery', () => {
  it('카드 목록 재진입 시 재사용할 수 있도록 staleTime을 부여한다', () => {
    useQueryMock.mockReturnValue({ data: undefined })

    renderHook(() => useStrategyOrderPreviewQuery('strategy-1'))

    expect(useQueryMock.mock.calls.at(-1)?.[0]).toEqual(expect.objectContaining({
      queryKey: orderKeys.preview('strategy-1'),
      staleTime: 60_000,
    }))
  })

  it('라이브 조회가 없어졌으므로 자동 재시도(refetchInterval)를 걸지 않는다', () => {
    useQueryMock.mockReturnValue({ data: undefined })

    renderHook(() => useStrategyOrderPreviewQuery('strategy-1'))

    expect(useQueryMock.mock.calls.at(-1)?.[0].refetchInterval).toBeUndefined()
  })
})

describe('useStrategyOrdersQuery', () => {
  const params = { from: '2026-07-01', to: '2026-07-31', direction: 'BUY', size: 20 }

  it('조회 조건을 키에 담고 과거 이력이라 1분간 신선하게 둔다', () => {
    useCursorMock.mockReturnValue({ items: [] })

    renderHook(() => useStrategyOrdersQuery('strategy-1', params))

    expect(useCursorMock.mock.calls.at(-1)?.[0]).toEqual(expect.objectContaining({
      queryKey: orderKeys.history('strategy-1', params),
      staleTime: 60_000,
      enabled: true,
    }))
  })

  it('fetchPage는 조건에 커서를 얹어 API를 호출한다', () => {
    useCursorMock.mockReturnValue({ items: [] })
    renderHook(() => useStrategyOrdersQuery('strategy-1', params, { enabled: false }))

    const opts = useCursorMock.mock.calls.at(-1)?.[0]
    opts.fetchPage('c1')

    expect(opts.enabled).toBe(false)
    expect(listStrategyOrdersMock).toHaveBeenCalledWith('strategy-1', { ...params, cursor: 'c1' })
  })
})
