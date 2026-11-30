import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@shared/api/errors'
import { reapply } from './index'

// /api/auth/reapply-done은 스펙 밖 Route Handler라 mockApi 키가 없다 — fetch를 직접 바꾼다
describe('reapply', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('성공 응답이면 끝난다', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(reapply()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/reapply-done', { method: 'POST' })
  })

  it('실패하면 서버 본문을 담은 ApiError를 던진다(호출부가 서버 detail을 보인다)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: '재신청 대기 중입니다.' }), { status: 409 })))

    const error = await reapply().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, body: { detail: '재신청 대기 중입니다.' } })
  })
})
