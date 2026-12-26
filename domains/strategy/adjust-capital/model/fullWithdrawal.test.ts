import { describe, expect, it } from 'vitest'
import { strategy } from '@domains/strategy/model/fixtures'
import { cycleEndNotice, endsCycle, withdrawSuccessMessage } from './fullWithdrawal'

describe('endsCycle', () => {
  it.each([
    ['INFINITE', 20, 20, true],
    ['INFINITE', 19, 20, false],
    ['INFINITE', null, 20, false],
    ['INFINITE', 0, 0, false],
    ['INFINITE', 20, null, false],
    ['PRIVACY', 20, 20, false],
    ['DCA', 20, 20, false],
  ] as const)('%s %s주 인출, 보유 %s주 → %s', (type, shares, currentHoldings, expected) => {
    expect(endsCycle(strategy({ type, currentHoldings }), shares)).toBe(expected)
  })
})

describe('cycleEndNotice', () => {
  it.each([
    ['자동 시작 켜짐', { cycleAutoStart: true }, /새 사이클이 자동으로 시작됩니다/],
    ['자동 시작 꺼짐', { cycleAutoStart: false }, /자동 시작이 꺼져 있어 전략이 일시중지되고/],
    ['이미 일시중지(자동 시작과 무관)', { cycleAutoStart: true, status: 'PAUSED' as const }, /일시중지 상태로 남고/],
  ])('%s', (_, over, expected) => {
    const notice = cycleEndNotice(strategy(over))
    expect(notice).toMatch(expected)
    expect(notice).not.toContain('계좌 예수금')
  })

  it.each([
    [60, '60%만 새 사이클에 넣고, 나머지는 계좌 예수금으로 남깁니다.'],
    [0, '새 사이클에 넣지 않고 계좌 예수금으로 남깁니다.'],
  ])('재투자 비율 %s%%면 남는 수익을 안내한다', (cycleReinvestPercent, expected) => {
    expect(cycleEndNotice(strategy({ cycleReinvestPercent }))).toContain(expected)
  })
})

describe('withdrawSuccessMessage', () => {
  const active = strategy({ cycleInProgress: true, currentHoldings: 20 })
  const ended = { status: 'PAUSED' as const, cycleInProgress: false, currentHoldings: 0 }

  it.each([
    ['새 사이클', active, { cycleInProgress: true, currentHoldings: 0 }, '투자금을 인출해 사이클을 끝내고 새 사이클을 시작했습니다'],
    ['자동 시작 꺼짐', active, ended, '투자금을 인출하고 사이클을 끝냈습니다. 전략을 일시중지했으며, 재개하면 새 사이클이 시작됩니다.'],
    ['새 사이클 실패', active, { ...ended, cycleAutoStart: true }, '투자금을 인출하고 사이클을 끝냈습니다. 새 사이클은 시작되지 않았고 전략은 일시중지 상태입니다.'],
    ['이미 일시중지', { ...active, status: 'PAUSED' as const }, ended, '투자금을 인출하고 사이클을 끝냈습니다. 전략을 재개하면 새 사이클이 시작됩니다.'],
    ['일부 인출', active, { cycleInProgress: true, currentHoldings: 5 }, '투자금을 인출했습니다'],
    ['PRIVACY 전량', active, { type: 'PRIVACY' as const, cycleInProgress: true, currentHoldings: 0 }, '투자금을 인출했습니다'],
  ])('%s', (_, before, saved, expected) => {
    expect(withdrawSuccessMessage(before, strategy(saved), 20)).toBe(expected)
  })

  it('보유 0에서 예수금만 인출하면 사이클 종료로 보지 않는다', () => {
    expect(withdrawSuccessMessage(active, strategy({ cycleInProgress: true, currentHoldings: 0 }), undefined)).toBe('투자금을 인출했습니다')
  })
})
