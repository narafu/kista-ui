import type { OrderDirection } from '@shared/lib/api-schema'

/** 이보다 많은 목록은 방향별로 묶어 가까운 주문만 먼저 보인다 — VR은 사다리 주문이 40건쯤 된다 */
const FOLD_LIMIT = 8
const NEAREST_COUNT = 3

export function isFoldable(orders: readonly unknown[]): boolean {
  return orders.length > FOLD_LIMIT
}

interface FoldableOrder {
  direction: string
  price: number
}

export interface OrderGroup<T> {
  direction: OrderDirection
  count: number
  /** 현재가에 가까운 가격부터 먼 가격까지. 시장가(가격 0)만 있으면 null */
  priceRange: { near: number; far: number } | null
  nearest: T[]
}

// 매수는 현재가 아래, 매도는 위에 걸린다 — 매수는 비싼 순, 매도는 싼 순이 현재가에 가까운 순이다
function byDistance(direction: OrderDirection) {
  return (a: FoldableOrder, b: FoldableOrder) => (direction === 'BUY' ? b.price - a.price : a.price - b.price)
}

export function groupByDirection<T extends FoldableOrder>(orders: readonly T[]): OrderGroup<T>[] {
  return (['BUY', 'SELL'] as const).flatMap((direction) => {
    const sorted = orders.filter((o) => o.direction === direction).sort(byDistance(direction))
    if (sorted.length === 0) return []
    const prices = sorted.map((o) => o.price).filter((p) => p > 0)
    return [{
      direction,
      count: sorted.length,
      priceRange: prices.length > 0 ? { near: prices[0], far: prices[prices.length - 1] } : null,
      nearest: sorted.slice(0, NEAREST_COUNT),
    }]
  })
}
