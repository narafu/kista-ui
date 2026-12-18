import { describe, expect, it } from 'vitest'
import { rejectCrossSiteWrite } from './originGuard'

function request(method: string, headers: Record<string, string> = {}): Request {
  return new Request('https://kista.test/api/auth/logout', { method, headers: { host: 'kista.test', ...headers } })
}

describe('rejectCrossSiteWrite', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('%s는 출처와 관계없이 통과시킨다', (method) => {
    expect(rejectCrossSiteWrite(request(method, { 'sec-fetch-site': 'cross-site' }))).toBeNull()
  })

  it.each(['same-origin', 'none'])('Sec-Fetch-Site %s 쓰기는 통과시킨다', (site) => {
    expect(rejectCrossSiteWrite(request('POST', { 'sec-fetch-site': site }))).toBeNull()
  })

  it.each(['cross-site', 'same-site'])('Sec-Fetch-Site %s 쓰기는 403으로 막는다', async (site) => {
    const res = rejectCrossSiteWrite(request('POST', { 'sec-fetch-site': site }))
    expect(res?.status).toBe(403)
    expect(await res?.json()).toEqual({ error: 'Forbidden' })
  })

  it('Sec-Fetch-Site가 있으면 Origin보다 우선한다', () => {
    const res = rejectCrossSiteWrite(request('DELETE', { 'sec-fetch-site': 'cross-site', origin: 'https://kista.test' }))
    expect(res?.status).toBe(403)
  })

  it('Sec-Fetch-Site가 없으면 Origin 호스트를 Host와 비교한다', () => {
    expect(rejectCrossSiteWrite(request('POST', { origin: 'https://kista.test' }))).toBeNull()
    expect(rejectCrossSiteWrite(request('POST', { origin: 'https://evil.example' }))?.status).toBe(403)
  })

  it('리버스 프록시 뒤에서는 X-Forwarded-Host 첫 값을 Host로 본다', () => {
    const behindProxy = { host: 'kista-ui:3000', 'x-forwarded-host': 'kista.test, internal' }
    expect(rejectCrossSiteWrite(request('POST', { ...behindProxy, origin: 'https://kista.test' }))).toBeNull()
    expect(rejectCrossSiteWrite(request('POST', { ...behindProxy, origin: 'https://evil.example' }))?.status).toBe(403)
  })

  it('Origin: null은 막는다', () => {
    expect(rejectCrossSiteWrite(request('POST', { origin: 'null' }))?.status).toBe(403)
  })

  it('Origin도 Sec-Fetch-Site도 없으면 브라우저 요청이 아니라 통과시킨다', () => {
    expect(rejectCrossSiteWrite(request('PATCH'))).toBeNull()
  })
})
