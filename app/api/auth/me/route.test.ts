import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAuthToken } from '@shared/lib/auth/token'
import { NextRequest } from 'next/server'
import { DELETE, GET } from './route'

vi.mock('@shared/lib/auth/token', () => ({ getAuthToken: vi.fn() }))

describe('GET /api/auth/me', () => {
  beforeEach(() => vi.stubEnv('API_BASE_URL', 'http://api.test'))
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it.each([
    ['내 정보', 'at', 200],
    ['토큰 없음', undefined, 401],
  ] as const)('%s 응답은 브라우저 캐시에 남기지 않는다', async (_, token, status) => {
    vi.mocked(getAuthToken).mockResolvedValue(token)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ id: 'u1' })))
    const response = await GET()
    expect(response.status).toBe(status)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })

  it('탈퇴 실패 응답도 남기지 않는다', async () => {
    vi.mocked(getAuthToken).mockResolvedValue(undefined)
    const response = await DELETE(new NextRequest('http://localhost:3000/api/auth/me', { method: 'DELETE' }))
    expect(response.status).toBe(401)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})
