import type { ComponentProps } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import type { Strategy } from '@domains/strategy/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { orderPreview } from '@domains/strategy/order/model/fixtures'
import { strategy as buildStrategy } from '@domains/strategy/model/fixtures'
import { $api } from '@shared/api/client'
import { mockApi } from '@testing/mockApi'
import { renderApp } from '@testing/renderApp'
import { NextOrderCard } from './NextOrderCard'

const XL = '(min-width: 1280px)'

// xl 쿼리만 matches를 바꾼다 — 전역 스텁(matches:false)을 덮어쓰고 afterEach에서 복원
function stubXl(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches && query === XL,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

// jsdom은 레이아웃이 없어 스크롤 치수를 프로토타입에서 흉내 낸다
const metrics = { scrollTop: 0, clientHeight: 100, scrollHeight: 300 }
const protoSpies = (['scrollTop', 'clientHeight', 'scrollHeight'] as const).map((k) =>
  ({ k, orig: Object.getOwnPropertyDescriptor(Element.prototype, k) }),
)
function stubMetrics() {
  for (const { k } of protoSpies) Object.defineProperty(Element.prototype, k, { configurable: true, get: () => metrics[k] })
}

afterEach(() => {
  vi.unstubAllGlobals()
  for (const { k, orig } of protoSpies) if (orig) Object.defineProperty(Element.prototype, k, orig)
  metrics.scrollTop = 0
})

const idle = { isPending: false, mutate: vi.fn() }

function renderCard(props: Partial<ComponentProps<typeof NextOrderCard>> = {}) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MetaProvider meta={testMeta}>
        <NextOrderCard
          strategy={{ id: 's1' } as Strategy}
          preview={undefined}
          isLoadingPreview={false}
          isPreviewError={false}
          previewError={null}
          mode="preview"
          canExecute
          bannerText={null}
          toggle={{ strategy: buildStrategy({ status: 'PAUSED' }), blocked: false, label: '재개', pause: idle, resume: idle }}
          {...props}
        />
      </MetaProvider>
    </QueryClientProvider>,
  )
}

describe('NextOrderCard xl 전용 스크롤 영역', () => {
  it('xl이면 키보드 스크롤 region으로 노출한다', () => {
    stubXl(true)
    renderCard()
    const region = screen.getByRole('region', { name: '다음 주문 목록' })
    expect(region).toHaveAttribute('tabindex', '0')
  })

  it('xl이 아니면 region이 없다', () => {
    stubXl(false)
    renderCard()
    expect(screen.queryByRole('region', { name: '다음 주문 목록' })).toBeNull()
  })

  it('xl에서 넘치면 하단 페이드를 그리고 끝까지 스크롤하면 걷는다', () => {
    stubXl(true)
    stubMetrics()
    const { container } = renderCard()
    const fade = () => container.querySelector('.bg-gradient-to-t')
    expect(fade()).not.toBeNull()
    metrics.scrollTop = 200
    screen.getByRole('region', { name: '다음 주문 목록' }).dispatchEvent(new Event('scroll'))
    return vi.waitFor(() => expect(fade()).toBeNull())
  })

  it('xl이 아니면 넘쳐도 페이드를 그리지 않는다', () => {
    stubXl(false)
    stubMetrics()
    const { container } = renderCard()
    expect(container.querySelector('.bg-gradient-to-t')).toBeNull()
  })
})

describe('NextOrderCard 모바일 정렬 컨트롤', () => {
  const order = (price: number) => ({ ticker: 'SOXL', direction: 'BUY', orderType: 'LOC', quantity: 1, price })
  const preview = (count: number) => ({ orders: [10, 30, 20].slice(0, count).map(order), todayOrders: [] }) as unknown as NextOrderPreview
  const control = () => screen.queryByRole('combobox', { name: '정렬 기준' })

  it.each([
    ['두 건 이하', { preview: preview(2) }, false],
    ['세 건 이상', { preview: preview(3) }, true],
    ['일시중지라 목록 대신 안내가 나올 때', { preview: preview(3), canExecute: false }, false],
  ])('%s', (_name, props, shown) => {
    renderCard(props)
    expect(control() !== null).toBe(shown)
  })

  it('고른 기준으로 목록을 정렬한다', async () => {
    renderCard({ preview: preview(3) })
    await userEvent.click(control()!)
    await userEvent.click(await screen.findByRole('option', { name: '주문가' }))
    const prices = within(screen.getAllByRole('list')[0]).getAllByRole('listitem').map((li) => li.textContent?.match(/\$(\d+)/)?.[1])
    expect(prices).toEqual(['30', '20', '10'])
  })
})

describe('NextOrderCard 많은 주문', () => {
  it('접힌 동안은 정렬 컨트롤을 감추고 펼치면 보인다', async () => {
    const orders = Array.from({ length: 9 }, (_, i) => ({ ticker: 'TQQQ', direction: 'BUY', orderType: 'LIMIT', quantity: 1, price: 50 - i }))
    renderCard({ preview: orderPreview({ orders } as Partial<NextOrderPreview>) })
    const control = () => screen.queryByRole('combobox', { name: '정렬 기준' })
    expect(control()).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: '전체 9건 보기' }))
    expect(control()).not.toBeNull()
  })
})

describe('NextOrderCard 목록별 펼침', () => {
  it('접수 목록을 펼쳐도 미접수 목록은 접힌 채로 있다', async () => {
    const ladder = (direction: string) => Array.from({ length: 9 }, (_, i) => ({ ticker: 'TQQQ', timing: 'AT_OPEN', direction, orderType: 'LIMIT', quantity: 1, price: 50 - i }))
    const preview = orderPreview({
      orders: ladder('BUY'),
      todayOrders: ladder('SELL').map((o, i) => ({ ...o, id: `s${i}`, status: 'PLACED' })),
      warnings: [{ code: 'BUY_UNPLACED', detail: '' }],
    } as Partial<NextOrderPreview>)
    renderCard({ mode: 'executed', preview })
    await userEvent.click(screen.getAllByRole('button', { name: '전체 9건 보기' })[0])
    expect(screen.getAllByRole('listitem')).toHaveLength(9 + 3)
    expect(screen.getByRole('button', { name: '전체 9건 보기' })).toBeInTheDocument()
  })
})

describe('NextOrderCard 재개 버튼', () => {
  it.each([[true, false], [false, true]])('운영 중=%s이면 보임=%s', (canExecute, shown) => {
    renderCard({ canExecute })
    expect(screen.queryByRole('button', { name: '재개' }) !== null).toBe(shown)
  })
})

describe('NextOrderCard 접수 뒤 남은 계획', () => {
  const order = (direction: string, price: number, timing = 'AT_OPEN') => ({ ticker: 'TQQQ', direction, orderType: 'LIMIT', timing, quantity: 1, price })
  const placed = (o: ReturnType<typeof order>) => ({ ...o, id: `${o.direction}-${o.price}`, status: 'PLACED' })
  const executed = (over: object, canExecute = true) =>
    renderCard({ mode: 'executed', canExecute, preview: orderPreview(over as Partial<NextOrderPreview>) })
  const prices = () => screen.getAllByRole('listitem').map((li) => li.textContent?.match(/\$(\d+)/)?.[1])

  it('개별 취소한 VR 단은 계획에 남아 있어도 보이지 않는다', () => {
    executed({ orders: [order('BUY', 89), order('BUY', 88), order('BUY', 87)], todayOrders: [placed(order('BUY', 89)), placed(order('BUY', 87))] })
    expect(prices()).toEqual(['89', '87'])
  })

  it('일시중지 중에는 남은 접수 주문만 보이고 미접수·접수 예정 목록은 숨긴다', () => {
    const preview = {
      orders: [order('BUY', 89), order('SELL', 120), order('SELL', 130, 'AT_CLOSE')],
      todayOrders: [placed(order('SELL', 120))],
      warnings: [{ code: 'BUY_UNPLACED', detail: '' }],
      ledgerCheck: { remainingLedger: 80, requiredBuyUsd: 100, sufficient: true, trimmed: true },
    }
    const { unmount } = executed(preview)
    expect(prices()).toEqual(['120', '89', '130'])
    unmount()
    executed(preview, false)
    expect(prices()).toEqual(['120'])
    expect(screen.queryByText(/매수 주문을 줄여 접수합니다/)).not.toBeInTheDocument()
    expect(screen.queryByText('오늘 접수된 매수 주문이 없습니다')).not.toBeInTheDocument()
  })
})

describe('NextOrderCard 취소 뒤 재조회', () => {
  it.each([
    ['전체 취소', '모두 취소'],
    ['취소', '주문 취소'],
  ])('"%s"하면 주문 내역도 다시 받게 한다 — 체결 대기 안내가 취소한 주문을 기다리지 않게', async (trigger, confirm) => {
    mockApi({
      'DELETE /api/trading-cycles/{id}/execute': { cancelledCount: 1, failedCount: 0, credentialFailedCount: 0 },
      'DELETE /api/orders/{orderId}': undefined,
    })
    const strategy = buildStrategy({ id: 's1' })
    const preview = orderPreview({ todayOrders: [{ id: 'o1', ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLACED' }] })
    const { queryClient } = renderApp(
      <NextOrderCard strategy={strategy} preview={preview as NextOrderPreview} isLoadingPreview={false} isPreviewError={false} previewError={null}
        mode="executed" canExecute bannerText={null} toggle={{ strategy, blocked: false, label: '일시중지', pause: idle, resume: idle }} />,
    )
    const { queryKey } = $api.queryOptions('get', '/api/trading-cycles/{id}/orders', { params: { path: { id: 's1' }, query: { status: 'PLACED', size: 1 } } })
    queryClient.setQueryData(queryKey, { items: [], hasMore: false, nextCursor: null })

    const user = userEvent.setup()
    await user.click(screen.getAllByRole('button', { name: trigger })[0])
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: confirm }))
    await waitFor(() => expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true))
  })

  it('한 건을 취소하면 주문 내역을 다 받기 전에도 다음 주문을 취소할 수 있다', async () => {
    const { requests } = mockApi({
      'DELETE /api/orders/{orderId}': undefined,
      'GET /api/trading-cycles/{id}/orders': () => new Promise<never>(() => {}),
    })
    const strategy = buildStrategy({ id: 's1' })
    const order = { ticker: 'TQQQ', timing: 'AT_OPEN', direction: 'BUY', orderType: 'LOC', quantity: 5, price: 20, status: 'PLACED' } as const
    const preview = orderPreview({ todayOrders: [{ id: 'o1', ...order }, { id: 'o2', ...order }] })
    function Orders() {
      $api.useQuery('get', '/api/trading-cycles/{id}/orders', { params: { path: { id: 's1' } } })
      return null
    }
    renderApp(
      <>
        <Orders />
        <NextOrderCard strategy={strategy} preview={preview as NextOrderPreview} isLoadingPreview={false} isPreviewError={false} previewError={null}
          mode="executed" canExecute bannerText={null} toggle={{ strategy, blocked: false, label: '일시중지', pause: idle, resume: idle }} />
      </>,
    )
    const user = userEvent.setup()
    await user.click(screen.getAllByRole('button', { name: '취소' })[0])
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: '주문 취소' }))
    await waitFor(() => expect(requests.some((r) => r.method === 'DELETE')).toBe(true))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.queryByText('취소 중…')).not.toBeInTheDocument())
  })
})
