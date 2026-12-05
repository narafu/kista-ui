import { describe, expect, it } from 'vitest'
import type { OrderWarning } from './types'
import { topOrderWarning, warningTone } from './signal'

const w = (code: OrderWarning['code']) => ({ code, detail: 'x' }) as OrderWarning

describe('topOrderWarning', () => {
  it('returns null without warnings', () => {
    expect(topOrderWarning([])).toBeNull()
  })

  it('picks the highest-priority rule regardless of input order', () => {
    expect(topOrderWarning([w('BUY_UNPLACED'), w('LEDGER_SHORTFALL')])).toEqual({ code: 'LEDGER_SHORTFALL', tone: 'error' })
  })

  it('maps unplaced to warn tone', () => {
    expect(topOrderWarning([w('SELL_UNPLACED')])).toEqual({ code: 'SELL_UNPLACED', tone: 'warn' })
  })
})

describe('warningTone', () => {
  it.each([
    ['LEDGER_SHORTFALL', 'error'],
    ['ACCOUNT_CASH_SHORTFALL', 'error'],
    ['HOLDINGS_SHORTFALL', 'error'],
    ['ACCOUNT_CASH_PARTIAL', 'warn'],
    ['BUY_UNPLACED', 'warn'],
    ['SELL_UNPLACED', 'warn'],
  ] as const)('%s → %s', (code, tone) => {
    expect(warningTone(code)).toBe(tone)
  })
})
