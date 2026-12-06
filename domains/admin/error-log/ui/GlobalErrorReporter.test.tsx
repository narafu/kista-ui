import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GlobalErrorReporter } from './GlobalErrorReporter'

const { reportClientErrorMock } = vi.hoisted(() => ({ reportClientErrorMock: vi.fn() }))

vi.mock('../api', () => ({ reportClientError: reportClientErrorMock }))

const fire = (message: string) =>
  window.dispatchEvent(new ErrorEvent('error', { error: new Error(message) }))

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
})
