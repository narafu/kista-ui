import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '@testing/mockApi'
import { setRequestCookies } from '@testing/nextHeaders'
import AdminLogsPage from './page'

const claims = (payload: object) => `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`

describe('AdminLogsPage', () => {
  beforeEach(() => setRequestCookies({ 'kista-token': claims({ role: 'ADMIN', status: 'ACTIVE' }) }))
  afterEach(() => vi.unstubAllEnvs())

  it('URL의 비활성 기준 일수만 이상 징후 조회에 싣는다(기간은 보내지 않는다)', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    const { requests } = mockApi({ 'GET /api/admin/logs/anomalies': { pausedAccounts: [], inactiveAccounts: [] } })

    await AdminLogsPage({ searchParams: Promise.resolve({ type: 'anomaly', anoDays: '14' }) })

    expect(requests.map((r) => Object.fromEntries(r.query))).toEqual([{ inactiveDays: '14' }])
  })
})
