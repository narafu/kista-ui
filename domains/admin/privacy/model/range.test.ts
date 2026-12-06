import { describe, expect, it } from 'vitest'

import { privacyRangeParams } from './range'

describe('privacyRangeParams', () => {
  it('sends exactly one server period parameter per preset', () => {
    expect(privacyRangeParams('ytd')).toEqual({ sinceYearlyReset: true })
    expect(privacyRangeParams('90d')).toEqual({ range: 'LAST_90_DAYS' })
    expect(privacyRangeParams('180d')).toEqual({ range: 'LAST_180_DAYS' })
    expect(privacyRangeParams('all')).toEqual({})
    expect(privacyRangeParams('custom', '2026-01-01', '2026-03-31')).toEqual({ from: '2026-01-01', to: '2026-03-31' })
    expect(privacyRangeParams('custom', '', '')).toEqual({ from: undefined, to: undefined })
  })
})
