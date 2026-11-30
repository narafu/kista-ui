import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useCursorInfiniteQuery } from './useCursorInfiniteQuery'

const { useInfiniteQueryMock } = vi.hoisted(() => ({ useInfiniteQueryMock: vi.fn() }))

vi.mock('@tanstack/react-query', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query')
  return { ...actual, useInfiniteQuery: useInfiniteQueryMock }
})

const result = (overrides: object = {}) => ({ data: undefined, hasNextPage: true, isPlaceholderData: false, fetchNextPage: vi.fn(), ...overrides })

describe('useCursorInfiniteQuery', () => {
  it('hasMore가 true일 때만 nextCursor로 다음 페이지를 잇는다', () => {
    useInfiniteQueryMock.mockReturnValue(result())
    renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))

    const { getNextPageParam } = useInfiniteQueryMock.mock.calls.at(-1)![0] as {
      getNextPageParam: (last: { items: []; nextCursor?: string | null; hasMore: boolean }) => string | undefined
    }
    expect(getNextPageParam({ items: [], nextCursor: 'c1', hasMore: true })).toBe('c1')
    expect(getNextPageParam({ items: [], nextCursor: 'c1', hasMore: false })).toBeUndefined()
  })

  it('staleTime을 주지 않으면 옵션에 키를 싣지 않는다(기본값·경로별 STALE_TIMES를 덮지 않게)', () => {
    useInfiniteQueryMock.mockReturnValue(result())
    renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    expect(useInfiniteQueryMock.mock.calls.at(-1)![0]).not.toHaveProperty('staleTime')
    renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn(), staleTime: 5 }))
    expect(useInfiniteQueryMock.mock.calls.at(-1)![0]).toHaveProperty('staleTime', 5)
  })

  it('placeholder(이전 조건 목록) 동안에는 hasNextPage를 끈다', () => {
    useInfiniteQueryMock.mockReturnValue(result({ isPlaceholderData: true }))
    const { result: r } = renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    expect(r.current.hasNextPage).toBe(false)

    useInfiniteQueryMock.mockReturnValue(result())
    const { result: r2 } = renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    expect(r2.current.hasNextPage).toBe(true)
  })

  it('다음 페이지 실패는 isFetchNextPageError로 기록하고 queryKey가 바뀌면 끈다', async () => {
    const fetchNextPage = vi.fn().mockResolvedValue({ isFetchNextPageError: true })
    useInfiniteQueryMock.mockReturnValue(result({ fetchNextPage }))
    const { result: r, rerender } = renderHook(({ k }) => useCursorInfiniteQuery({ queryKey: [k], fetchPage: vi.fn() }), { initialProps: { k: 'a' } })
    await act(() => r.current.fetchNextPage())
    expect(r.current.isFetchNextPageError).toBe(true)

    rerender({ k: 'b' })
    expect(r.current.isFetchNextPageError).toBe(false)
  })

  it('데이터가 있으면 isError를 오류 화면으로 넘기지 않는다', () => {
    useInfiniteQueryMock.mockReturnValue(result({ isError: true, data: { pages: [{ items: [1], hasMore: false }] } }))
    const { result: r } = renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    expect(r.current.isError).toBe(false)
    expect(r.current.items).toEqual([1])

    useInfiniteQueryMock.mockReturnValue(result({ isError: true }))
    const { result: r2 } = renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    expect(r2.current.isError).toBe(true)
  })

  it('enabled=false면 placeholderData를 붙이지 않는다', () => {
    useInfiniteQueryMock.mockReturnValue(result())
    renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn(), enabled: false }))
    expect(useInfiniteQueryMock.mock.calls.at(-1)![0].placeholderData).toBeUndefined()

    renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    expect(useInfiniteQueryMock.mock.calls.at(-1)![0].placeholderData).toBeTypeOf('function')
  })

  it('클릭 시점에 재조회 중이었으면 끝난 뒤 한 번 더 받고, 아니면 한 번만 받는다', async () => {
    const refetching = vi.fn().mockResolvedValue({ hasNextPage: true })
    useInfiniteQueryMock.mockReturnValue(result({ isFetching: true, isFetchingNextPage: false, fetchNextPage: refetching }))
    const { result: r } = renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    await act(() => r.current.fetchNextPage())
    expect(refetching).toHaveBeenCalledTimes(2)

    const idle = vi.fn().mockResolvedValue({ hasNextPage: true })
    useInfiniteQueryMock.mockReturnValue(result({ isFetching: false, isFetchingNextPage: false, fetchNextPage: idle }))
    const { result: r2 } = renderHook(() => useCursorInfiniteQuery({ queryKey: ['k'], fetchPage: vi.fn() }))
    await act(() => r2.current.fetchNextPage())
    expect(idle).toHaveBeenCalledTimes(1)
  })
})
