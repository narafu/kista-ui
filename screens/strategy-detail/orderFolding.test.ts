import { describe, expect, it } from 'vitest'
import { groupByDirection, isFoldable } from './orderFolding'

const order = (direction: string, price: number) => ({ direction, price })

describe('isFoldable', () => {
  it.each([[8, false], [9, true]])('%i건 → %s', (count, expected) => {
    expect(isFoldable(Array.from({ length: count }))).toBe(expected)
  })
})

describe('groupByDirection', () => {
  it('매수는 비싼 순, 매도는 싼 순으로 현재가에 가까운 3건을 고른다', () => {
    const orders = [40, 45, 42, 41].map((p) => order('BUY', p)).concat([70, 62, 66, 64].map((p) => order('SELL', p)))
    const [buy, sell] = groupByDirection(orders)
    expect(buy).toMatchObject({ direction: 'BUY', count: 4, priceRange: { near: 45, far: 40 } })
    expect(buy.nearest.map((o) => o.price)).toEqual([45, 42, 41])
    expect(sell).toMatchObject({ direction: 'SELL', count: 4, priceRange: { near: 62, far: 70 } })
    expect(sell.nearest.map((o) => o.price)).toEqual([62, 64, 66])
  })

  it('없는 방향은 묶음을 만들지 않고, 시장가만 있으면 가격 범위가 없다', () => {
    expect(groupByDirection([order('SELL', 0)])).toMatchObject([{ direction: 'SELL', priceRange: null }])
  })
})
