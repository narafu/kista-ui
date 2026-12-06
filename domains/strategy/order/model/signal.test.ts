import { describe, expect, it } from 'vitest'
import type { OrderWarning } from './types'
import { topOrderWarning } from './signal'

const w = (code: OrderWarning['code']) => ({ code, detail: 'x' }) as OrderWarning

describe('topOrderWarning', () => {
  it('returns null without warnings', () => {
    expect(topOrderWarning([])).toBeNull()
  })

  it('picks the highest-priority rule regardless of input order', () => {
    expect(topOrderWarning([w('BUY_UNPLACED'), w('LEDGER_SHORTFALL')])).toEqual({ code: 'LEDGER_SHORTFALL', tone: 'error' })
  })
})
