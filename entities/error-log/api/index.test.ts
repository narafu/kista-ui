import { describe, expect, it, vi } from 'vitest'
import { apiError, mockApi } from '@testing/mockApi'
import { reportClientError } from './index'

describe('entities/error-log/api reportClientError', () => {
  it('POST /api/client-errors로 전달한다', async () => {
    const { requests } = mockApi({ 'POST /api/client-errors': undefined as never })

    await reportClientError({ errorType: 'TypeError', message: 'boom' })

    expect(requests).toMatchObject([{ method: 'POST', path: '/api/client-errors', body: { errorType: 'TypeError', message: 'boom' } }])
  })

  it('keepalive로 보낸다 — 리포트 직후 새로고침돼도 요청이 끊기지 않게', async () => {
    mockApi({ 'POST /api/client-errors': undefined as never })
    const spy = vi.mocked(globalThis.fetch)

    await reportClientError({ errorType: 'ChunkLoadError' })

    expect((spy.mock.calls[0][0] as Request).keepalive).toBe(true)
  })

  it('요청 실패는 무시하고 throw하지 않는다', async () => {
    mockApi({ 'POST /api/client-errors': apiError(500) })

    await expect(reportClientError({ errorType: 'TypeError' })).resolves.toBeUndefined()
  })
})
