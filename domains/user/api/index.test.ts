import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@shared/api/errors'
import { apiError, mockApi } from '@testing/mockApi'
import { reapply } from './index'

const { refreshSessionMock, logoutMock } = vi.hoisted(() => ({
  refreshSessionMock: vi.fn(async (): Promise<'ok' | 'rejected' | 'unavailable'> => 'ok'),
  logoutMock: vi.fn(async () => undefined as never),
}))
vi.mock('@shared/lib/auth/browserSession', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@shared/lib/auth/browserSession')>()),
  refreshSession: refreshSessionMock,
  logout: logoutMock,
}))

describe('reapply', () => {
  // 재신청이 상태를 바꿔 옛 AT(status=REJECTED)가 무효가 된다 — 대기 화면으로 가기 전에 갱신해야 proxy가 /rejected로 되돌리지 않는다
  it('재신청한 뒤 AT를 갱신한다', async () => {
    refreshSessionMock.mockClear()
    const { requests } = mockApi({ 'POST /api/auth/approval-requests': undefined })

    await expect(reapply()).resolves.toBeUndefined()
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['POST /api/auth/approval-requests'])
    expect(refreshSessionMock).toHaveBeenCalledTimes(1)
  })

  it('갱신 결과를 알 수 없으면 503 ApiError로 실패시켜 호출부가 이동하지 않게 한다', async () => {
    refreshSessionMock.mockResolvedValueOnce('unavailable')
    mockApi({ 'POST /api/auth/approval-requests': undefined })
    await expect(reapply()).rejects.toMatchObject({ status: 503 })
  })

  it('갱신이 거절되면 로그아웃한다', async () => {
    logoutMock.mockClear()
    refreshSessionMock.mockResolvedValueOnce('rejected')
    mockApi({ 'POST /api/auth/approval-requests': undefined })
    await reapply()
    expect(logoutMock).toHaveBeenCalledTimes(1)
  })

  it('실패하면 서버 본문을 담은 ApiError를 던지고 갱신하지 않는다(호출부가 서버 detail을 보인다)', async () => {
    refreshSessionMock.mockClear()
    mockApi({ 'POST /api/auth/approval-requests': apiError(409, { detail: '재신청 대기 중입니다.' }) })

    const error = await reapply().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, body: { detail: '재신청 대기 중입니다.' } })
    expect(refreshSessionMock).not.toHaveBeenCalled()
  })
})
