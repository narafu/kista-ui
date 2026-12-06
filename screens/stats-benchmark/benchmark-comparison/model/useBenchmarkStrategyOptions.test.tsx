import { renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import { useBenchmarkStrategyOptions } from './useBenchmarkStrategyOptions'

describe('useBenchmarkStrategyOptions', () => {
  it('모의계좌 전략만 벤치마크 선택지에서 뺀다', async () => {
    mockApi({
      'GET /api/trading-cycles': {
        items: [
          { id: 's1', accountId: 'toss' },
          { id: 's2', accountId: 'mock' },
          { id: 's3', accountId: 'meritz' },
        ],
      } as never,
      'GET /api/accounts': {
        items: [
          { id: 'toss', broker: 'TOSS' },
          { id: 'mock', broker: 'MOCK' },
          { id: 'meritz', broker: 'MERITZ' },
        ],
      } as never,
    })
    const queryClient = createQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )

    const { result } = renderHook(() => useBenchmarkStrategyOptions(true), { wrapper })

    await waitFor(() => expect(result.current.strategies.map((s) => s.id)).toEqual(['s1', 's3']))
  })
})
