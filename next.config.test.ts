import { afterEach, describe, expect, it, vi } from 'vitest'
import nextConfig from './next.config'

describe('next.config 응답 헤더', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('운영 빌드는 CSP와 Caddy가 붙이지 않는 보안 헤더를 붙인다', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const [rule] = await nextConfig.headers!()
    const headers = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]))
    expect(headers['Content-Security-Policy']).toContain("default-src 'self'")
    expect(headers['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()')
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin')
  })

  it('개발 서버에는 붙이지 않는다', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    expect(await nextConfig.headers!()).toEqual([])
  })
})
