import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { earliestNextExecution } from '@domains/strategy/model/dcaFormat'
import { type Strategy } from '@domains/strategy/model/types'

export type TodayOrderTier = 'blocked' | 'placed' | 'planned' | 'none'

const TIER_RANK: Record<TodayOrderTier, number> = { blocked: 0, placed: 1, planned: 2, none: 3 }

// 막힘 판정은 서버 warnings만 본다(UI 재판정 금지). DCA는 미리보기 없이 다음 판정일이 오늘(KST) 이전인지로 나눈다(D10)
// 지난 판정일이 남아 있으면 놓친 판정이라 접지 않고 예정에 둔다
export function todayOrderTier(strategy: Strategy, preview: NextOrderPreview | undefined, today: string): TodayOrderTier {
  if (strategy.type === 'DCA') {
    const next = earliestNextExecution(strategy.dca?.rules ?? [])?.nextExecution?.kstTradeDate
    return next !== undefined && next <= today ? 'planned' : 'none'
  }
  if (!preview) return 'none'
  if (preview.warnings.length > 0) return 'blocked'
  if (preview.todayOrders.length > 0) return 'placed'
  if (preview.orders.length > 0) return 'planned'
  return 'none'
}

// Array.prototype.sort는 안정 정렬이라 같은 단계는 서버 순서를 유지한다
export function sortByTier<T>(items: T[], tierOf: (item: T) => TodayOrderTier): T[] {
  return [...items].sort((a, b) => TIER_RANK[tierOf(a)] - TIER_RANK[tierOf(b)])
}
