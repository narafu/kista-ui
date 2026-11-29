import { describe, expect, it } from 'vitest'

import { adminKeys } from './queryKeys'

describe('adminKeys', () => {
  it('keeps distinct normalized user date ranges in separate cache entries', () => {
    expect(adminKeys.users({ from: '2026-07-01', to: '2026-07-31' }))
      .toEqual(['admin', 'users', 'list', 'ALL', '2026-07-01', '2026-07-31', ''])
    expect(adminKeys.users({ to: '2026-07-31', from: '2026-07-01' }))
      .toEqual(['admin', 'users', 'list', 'ALL', '2026-07-01', '2026-07-31', ''])
    expect(adminKeys.users()).toEqual(['admin', 'users', 'list', 'ALL', '', '', ''])
  })

  it('keeps dropdown candidates under the users root so user mutations refresh them', () => {
    expect(adminKeys.userOptions().slice(0, 2)).toEqual(adminKeys.usersRoot())
    expect(adminKeys.userOptions()).not.toEqual(adminKeys.users().slice(0, 3))
  })
})
