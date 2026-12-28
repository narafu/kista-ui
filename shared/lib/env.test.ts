import { afterEach, describe, expect, it, vi } from 'vitest'
import { getApiBaseUrl, getApiBaseUrlOrNull } from './env'

describe('getApiBaseUrl', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('API_BASE_URL을 쓴다', () => {
    vi.stubEnv('API_BASE_URL', 'http://internal:8080')
    expect(getApiBaseUrl()).toBe('http://internal:8080')
    expect(getApiBaseUrlOrNull()).toBe('http://internal:8080')
  })

  it('없으면 다른 주소로 대신하지 않는다 — throw / OrNull은 null', () => {
    vi.stubEnv('API_BASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://public.example')
    expect(() => getApiBaseUrl()).toThrow('API_BASE_URL is not configured')
    expect(getApiBaseUrlOrNull()).toBeNull()
  })
})
