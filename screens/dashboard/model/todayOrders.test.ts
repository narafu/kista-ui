import { describe, expect, it } from 'vitest'
import type { NextOrderPreview, OrderWarning } from '@domains/strategy/order/model/types'
import { dcaRule, strategy } from '@domains/strategy/model/fixtures'
import { sortByTier, todayOrderTier, type TodayOrderTier } from './todayOrders'

// dcaRule 픽스처의 다음 판정일(kstTradeDate)과 같은 서버 거래일
const TRADE_DATE = '2026-10-31'
const preview = (over: Partial<NextOrderPreview> = {}): NextOrderPreview => ({
  tradeDate: '2026-12-05', orders: [], todayOrders: [], otherStrategiesPlannedBuyUsd: 0, warnings: [], marketClosedToday: false,
  ...over,
})
const warning: OrderWarning = { code: 'ACCOUNT_CASH_SHORTFALL', detail: '계좌 예수금이 부족합니다' }
const order = { direction: 'BUY', price: 10, quantity: 1 } as NextOrderPreview['orders'][number]
const placed = { status: 'PLACED', direction: 'BUY' } as NextOrderPreview['todayOrders'][number]

describe('todayOrderTier', () => {
  it('막힘이 접수보다 먼저다', () => {
    expect(todayOrderTier(strategy(), preview({ warnings: [warning], todayOrders: [placed] }), TRADE_DATE)).toBe('blocked')
  })
  it('접수·예정·없음', () => {
    expect(todayOrderTier(strategy(), preview({ todayOrders: [placed] }), TRADE_DATE)).toBe('placed')
    expect(todayOrderTier(strategy(), preview({ orders: [order] }), TRADE_DATE)).toBe('planned')
    expect(todayOrderTier(strategy(), preview(), TRADE_DATE)).toBe('none')
    expect(todayOrderTier(strategy(), undefined, TRADE_DATE)).toBe('none')
  })
  it('DCA는 다음 판정일이 서버 거래일이거나 지났을 때만 예정이다', () => {
    const dca = (rules: ReturnType<typeof dcaRule>[]) => strategy({ type: 'DCA', dca: { rules } as never })
    expect(todayOrderTier(dca([dcaRule()]), undefined, TRADE_DATE)).toBe('planned')
    expect(todayOrderTier(dca([dcaRule()]), undefined, '2026-11-01')).toBe('planned')
    expect(todayOrderTier(dca([dcaRule()]), undefined, '2026-10-30')).toBe('none')
    expect(todayOrderTier(dca([dcaRule({ nextExecution: null })]), undefined, TRADE_DATE)).toBe('none')
  })
})

describe('sortByTier', () => {
  it('막힘 → 접수 → 예정 → 없음, 같은 단계는 원래 순서', () => {
    const items: Array<{ id: string; tier: TodayOrderTier }> = [
      { id: 'none', tier: 'none' }, { id: 'planned', tier: 'planned' }, { id: 'blocked', tier: 'blocked' }, { id: 'placed', tier: 'placed' }, { id: 'planned2', tier: 'planned' },
    ]
    expect(sortByTier(items, (i) => i.tier).map((i) => i.id)).toEqual(['blocked', 'placed', 'planned', 'planned2', 'none'])
  })
})
