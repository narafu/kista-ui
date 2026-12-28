import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { $api } from '@shared/api/client'
import { mockApi } from '@testing/mockApi'
import { setRequestCookies } from '@testing/nextHeaders'
import EditStrategyPage from './page'

// 서버 요청 컨텍스트(쿠키)는 단위 테스트에 없어 next/headers 전역 대역에 토큰만 넣는다 — 데이터는 mockApi가 받는다
beforeEach(() => setRequestCookies({ 'kista-token': 'server-token' }))

function findBoundary(node: ReactNode): ReactElement<{ state: { queries: Array<{ queryKey: unknown; state: { data: unknown } }> } }> | undefined {
  if (!isValidElement<{ children?: ReactNode }>(node)) return undefined
  if (node.type === HydrationBoundary) return node as never
  return findBoundary(node.props.children)
}

describe('EditStrategyPage', () => {
  it('seeds the strategy detail cache so the form reads trade-sensitive fields from React Query on first paint', async () => {
    const strategy = { id: 'strategy-1', accountId: 'account-1', ticker: 'TQQQ', type: 'INFINITE', status: 'ACTIVE', currentHoldings: 2 }
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    mockApi({
      'GET /api/accounts/{id}': { id: 'account-1', nickname: 'main', accountNoMasked: '1-***', broker: 'TOSS' },
      'GET /api/trading-cycles/{id}': strategy,
    } as never)

    const element = await EditStrategyPage({ params: Promise.resolve({ id: 'account-1', sid: 'strategy-1' }) })

    const seeded = findBoundary(element)?.props.state.queries.find(
      (query) => JSON.stringify(query.queryKey) === JSON.stringify($api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: 'strategy-1' } } }).queryKey),
    )
    expect(seeded?.state.data).toMatchObject({ id: 'strategy-1', ticker: 'TQQQ', currentHoldings: 2 })
  })

  it('VR 전략은 VR 재설정 화면으로 보낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    mockApi({
      'GET /api/accounts/{id}': { id: 'account-1', nickname: 'main', accountNoMasked: '1-***', broker: 'TOSS' },
      'GET /api/trading-cycles/{id}': { id: 'strategy-1', accountId: 'account-1', ticker: 'TQQQ', type: 'VR', status: 'ACTIVE' },
    } as never)

    await expect(EditStrategyPage({ params: Promise.resolve({ id: 'account-1', sid: 'strategy-1' }) })).rejects.toMatchObject({
      digest: expect.stringContaining('/accounts/account-1/strategies/strategy-1/reconfigure-vr'),
    })
  })
})
