import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Account } from '@entities/account'
import { $api } from '@shared/api/client'
import { createQueryClient } from '@shared/lib/query'
import { DashboardContent } from './DashboardContent'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: React.ComponentProps<'a'>) => <a href={href} {...props}>{children}</a>,
}))

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element -- 테스트용 next/image mock
  default: ({ alt, ...props }: React.ComponentProps<'img'>) => <img alt={alt} {...props} />,
}))

vi.mock('@widgets/dashboard/MarketChartCard', () => ({
  MarketChartCard: () => <div>market chart</div>,
}))

vi.mock('@entities/meta', async () => {
  const { testLabelOf } = await import('@entities/meta/__fixtures__/testMeta')
  return { useMeta: () => ({ labelOf: testLabelOf }) }
})

vi.mock('@features/account/create-account', () => ({
  NewAccountButton: ({ children }: { children: React.ReactNode }) => <button type="button">{children}</button>,
}))

// 목록은 봉투({ items }) 그대로 캐시에 있다 — useAccountsQuery가 select로 푼다
const accountsKey = $api.queryOptions('get', '/api/accounts').queryKey
const strategiesKey = $api.queryOptions('get', '/api/trading-cycles').queryKey

const account: Account = {
  id: 'account-1',
  nickname: '캐시 계좌',
  accountNoMasked: '123-***',
  currency: 'USD',
  apiKeyExpiry: { status: 'NONE' },
  broker: 'MOCK',
}

// marketPanels는 app/(main)/dashboard/page.tsx가 조립해 주입하는 slot이다 — DashboardContent는
// 그 내용을 모른 채 그대로 전달만 하므로, 여기서는 식별 가능한 sentinel로 전달 여부만 검증한다.
const marketPanelsSentinel = <div data-testid="market-panels-sentinel">market panels</div>

function renderWithClient(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <DashboardContent marketPanels={marketPanelsSentinel} isAuthenticated />
    </QueryClientProvider>,
  )
}

describe('DashboardContent', () => {
  it('switches from the first-account CTA to the overview when the query cache gains an account', async () => {
    const client = createQueryClient()
    client.setQueryData(accountsKey, { items: [] })
    client.setQueryData(strategiesKey, { items: [] })

    renderWithClient(client)
    expect(screen.getByText('첫 계좌 등록')).toBeInTheDocument()
    expect(screen.getAllByTestId('market-panels-sentinel').length).toBeGreaterThan(0)

    client.setQueryData(accountsKey, { items: [account] })

    await waitFor(() => {
      expect(screen.queryByText('첫 계좌 등록')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: '오늘의 주문' })).toBeInTheDocument()
    expect(screen.getAllByTestId('market-panels-sentinel').length).toBeGreaterThan(0)
  })

  it('renders the empty state without fetching accounts when unauthenticated', () => {
    const client = createQueryClient()

    render(
      <QueryClientProvider client={client}>
        <DashboardContent marketPanels={marketPanelsSentinel} isAuthenticated={false} />
      </QueryClientProvider>,
    )

    expect(screen.getByText('첫 계좌 등록')).toBeInTheDocument()
    // enabled: false면 useQuery는 큐리를 절대 fetch하지 않는다 — 게스트가 401 → 자동로그아웃
    // 리로드 루프에 빠지지 않는지를 이 fetchStatus/dataUpdateCount로 검증한다
    const queryState = client.getQueryState(accountsKey)
    expect(queryState?.fetchStatus ?? 'idle').toBe('idle')
    expect(queryState?.dataUpdateCount ?? 0).toBe(0)
    // 비회원에게는 오늘의 주문 구역도, 전략 목록 요청도 없다
    expect(screen.queryByText('오늘의 주문')).not.toBeInTheDocument()
    const strategiesState = client.getQueryState(strategiesKey)
    expect(strategiesState?.fetchStatus ?? 'idle').toBe('idle')
    expect(strategiesState?.dataUpdateCount ?? 0).toBe(0)
  })

  it('keeps market panels with an inline notice instead of throwing when the account query fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    const client = createQueryClient()

    renderWithClient(client)

    expect(await screen.findByText('계좌 정보를 불러오지 못했습니다.')).toBeInTheDocument()
    expect(screen.getByTestId('market-panels-sentinel')).toBeInTheDocument()
    expect(screen.queryByText('첫 계좌 등록')).not.toBeInTheDocument()
    client.clear()
    vi.unstubAllGlobals()
  })
})
