import { afterEach, describe, expect, it, vi } from 'vitest'
import { reportServerError } from './server'

const request = { path: '/x?code=secret', method: 'GET' }
const context = { routePath: '/x/[id]', routeType: 'render' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('reportServerError', () => {
  it('posts a sanitized body directly to the api without auth headers', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    const fetchMock = vi.fn().mockResolvedValue(new Response(null))
    vi.stubGlobal('fetch', fetchMock)
    const error = Object.assign(new Error('boom'), { digest: '123' })

    await reportServerError(error, request, context)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://api.test/api/client-errors')
    expect(init.method).toBe('POST')
    expect(Object.keys(init.headers).map((k) => k.toLowerCase())).toEqual(['content-type'])
    const body = JSON.parse(init.body)
    expect(body.errorType).toBe('Error')
    expect(body.message).toBe('boom')
    expect(body.context).toEqual({
      pathname: '/x', source: 'server', method: 'GET', routePath: '/x/[id]', routeType: 'render', digest: '123',
    })
    expect(init.body).not.toContain('secret')
  })

  it.each([
    [Object.assign(new Error(''), { name: 'ResponseAborted' }), '/api/[[...path]]'],
    [new Error('failed to pipe response'), '/api/trades/stream'],
  ])('skips expected disconnects (%s on %s)', async (error, routePath) => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await reportServerError(error, request, { routePath, routeType: 'route' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('still reports pipe failures outside the trade stream', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    const fetchMock = vi.fn().mockResolvedValue(new Response(null))
    vi.stubGlobal('fetch', fetchMock)
    await reportServerError(new Error('failed to pipe response'), request, { routePath: '/api/[[...path]]', routeType: 'route' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does nothing without API_BASE_URL', async () => {
    vi.stubEnv('API_BASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await reportServerError(new Error('x'), request, context)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('swallows fetch failures', async () => {
    vi.stubEnv('API_BASE_URL', 'http://api.test')
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('down')))
    await expect(reportServerError(new Error('x'), request, context)).resolves.toBeUndefined()
  })
})
