import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GlobalErrorReporter } from './GlobalErrorReporter'

const { reportClientErrorMock } = vi.hoisted(() => ({ reportClientErrorMock: vi.fn() }))

vi.mock('./client', () => ({ reportClientError: reportClientErrorMock }))

const fire = (message: string) => window.dispatchEvent(new ErrorEvent('error', { error: new Error(message) }))

describe('GlobalErrorReporter', () => {
  beforeEach(() => reportClientErrorMock.mockClear())

  it('reports a window error once with source and pathname', () => {
    render(<GlobalErrorReporter />)
    fire('boom-1')
    expect(reportClientErrorMock).toHaveBeenCalledTimes(1)
    const input = reportClientErrorMock.mock.calls[0][0]
    expect(input.errorType).toBe('Error')
    expect(input.message).toBe('boom-1')
    expect(input.context).toEqual({ pathname: location.pathname, source: 'window' })
  })

  it('does not resend the same error', () => {
    render(<GlobalErrorReporter />)
    fire('boom-2')
    fire('boom-2')
    expect(reportClientErrorMock).toHaveBeenCalledTimes(1)
  })

  it('reports a different message', () => {
    render(<GlobalErrorReporter />)
    fire('boom-3')
    fire('boom-4')
    expect(reportClientErrorMock).toHaveBeenCalledTimes(2)
  })

  it('ignores an ErrorEvent without error', () => {
    render(<GlobalErrorReporter />)
    window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.' }))
    expect(reportClientErrorMock).not.toHaveBeenCalled()
  })

  it('reports an unhandled rejection with a string reason', () => {
    render(<GlobalErrorReporter />)
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'x' }))
    const input = reportClientErrorMock.mock.calls[0][0]
    expect(input.errorType).toBe('UnhandledRejection')
    expect(input.message).toBe('x')
    expect(input.context.source).toBe('rejection')
  })

  it('stops reporting after unmount', () => {
    const { unmount } = render(<GlobalErrorReporter />)
    unmount()
    // 사용자 error 리스너가 0개면 vitest가 dispatch한 ErrorEvent를 처리되지 않은 예외로 올린다 — 자리만 지키는 리스너를 둔다
    const keep = () => {}
    window.addEventListener('error', keep)
    fire('boom-6')
    window.removeEventListener('error', keep)
    expect(reportClientErrorMock).not.toHaveBeenCalled()
  })

  it('caps reports per page load even when every message differs', async () => {
    vi.resetModules()
    const { GlobalErrorReporter: Fresh } = await import('./GlobalErrorReporter')
    render(<Fresh />)
    for (let n = 0; n < 25; n++) fire(`cycle ${n} not found`)
    expect(reportClientErrorMock).toHaveBeenCalledTimes(20)
  })

  it('reports a prototype-less rejection reason without throwing in the listener', () => {
    render(<GlobalErrorReporter />)
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: Object.create(null) }))
    expect(reportClientErrorMock.mock.calls[0][0].message).toBe('[object Object]')
  })

  const rejectWithStack = (stack: string) => {
    const reason = Object.assign(new Error('Failed to connect to MetaMask'), { stack })
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))
  }

  it('drops a rejection thrown only from a browser extension', () => {
    render(<GlobalErrorReporter />)
    rejectWithStack('Error: Failed to connect to MetaMask\n    at o (chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/scripts/inpage.js:1:1)')
    rejectWithStack('Error: ext-2\nfn@moz-extension://abc/inpage.js:1:1')
    expect(reportClientErrorMock).not.toHaveBeenCalled()
  })

  it('drops a window error whose filename is a browser extension', () => {
    render(<GlobalErrorReporter />)
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('ext-3'), filename: 'safari-web-extension://abc/content.js' }))
    expect(reportClientErrorMock).not.toHaveBeenCalled()
  })

  it('still reports an app error whose stack passes through an extension wrapper', () => {
    render(<GlobalErrorReporter />)
    rejectWithStack(`Error: app\n    at wrapped (chrome-extension://abc/hook.js:1:1)\n    at load (${location.origin}/_next/static/chunks/app.js:1:1)`)
    expect(reportClientErrorMock).toHaveBeenCalledTimes(1)
  })

  it('still reports a window error from an extension wrapper when the stack has app frames', () => {
    render(<GlobalErrorReporter />)
    const error = Object.assign(new Error('app-sync'), {
      stack: `Error: app-sync\n    at wrapped (chrome-extension://abc/hook.js:1:1)\n    at load (${location.origin}/_next/static/chunks/app.js:1:1)`,
    })
    window.dispatchEvent(new ErrorEvent('error', { error, filename: 'chrome-extension://abc/hook.js' }))
    expect(reportClientErrorMock).toHaveBeenCalledTimes(1)
  })
})
