import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { apiError, mockApi } from '@testing/mockApi'
import { useAssetCategoryLabel } from './useFinanceQueries'

function setup(handlers: Parameters<typeof mockApi>[0]) {
  mockApi(handlers)
  const queryClient = createQueryClient()
  return renderHook(() => useAssetCategoryLabel(), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
}

describe('useAssetCategoryLabel', () => {
  it('목록을 받으면 하위 카테고리 이름까지 찾고, 목록에 없는 id(삭제된 루트)는 삭제된 카테고리로 보인다', async () => {
    const { result } = setup({
      'GET /api/finance/categories': { items: [{ id: 'c1', name: '현금', children: [{ id: 'c2', name: '예금', children: [] }] }] },
    } as never)

    await waitFor(() => expect(result.current('c2')).toBe('예금'))
    expect(result.current('gone')).toBe('삭제된 카테고리')
  })

  it('목록 조회가 실패하면 로딩 표시(…) 대신 알 수 없는 카테고리를 보인다(삭제 여부를 모른다)', async () => {
    const { result } = setup({ 'GET /api/finance/categories': apiError(500) } as never)

    expect(result.current('c1')).toBe('…')
    await waitFor(() => expect(result.current('c1')).toBe('알 수 없는 카테고리'))
  })
})
