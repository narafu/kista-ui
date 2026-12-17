import type { ComponentProps } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MetaProvider } from '@domains/meta/providers/MetaProvider'
import { testMeta } from '@domains/meta/__fixtures__/testMeta'
import type { Strategy } from '@domains/strategy/model/types'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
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
