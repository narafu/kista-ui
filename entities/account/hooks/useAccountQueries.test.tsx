import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { PropsWithChildren } from 'react'
import { describe, expect, it } from 'vitest'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { mockApi } from '@testing/mockApi'
import type { Account } from '../model/types'
import { useAccountsQuery } from './useAccountQueries'

const account = (id: string, broker: string) => ({ id, broker, nickname: id }) as Account

describe('useAccountsQuery', () => {
  it('목록을 받아 모의계좌를 뒤로 정렬해 돌려준다', async () => {
    const { requests } = mockApi({
      'GET /api/accounts': { items: [account('mock-1', 'MOCK'), account('real-1', 'TOSS'), account('real-2', 'TOSS')] } as never,
    })
    const queryClient = createQueryClient()
    const wrapper = ({ children }: PropsWithChildren) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>

    const { result } = renderHook(() => useAccountsQuery(), { wrapper })

    await waitFor(() => expect(result.current.data?.map((a) => a.id)).toEqual(['real-1', 'real-2', 'mock-1']))
    expect(requests).toHaveLength(1)
  })
})
