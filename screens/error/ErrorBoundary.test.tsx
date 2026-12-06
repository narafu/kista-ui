import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PageErrorBoundary, SegmentErrorBoundary } from './ErrorBoundary'

const props = vi.hoisted(() => ({ last: null as Record<string, unknown> | null }))
vi.mock('./ErrorDisplay', () => ({
  ErrorDisplay: (p: Record<string, unknown>) => {
    props.last = p
    return null
  },
}))

const error = new Error('boom')

describe('오류 경계', () => {
  it('Page는 standalone, Segment는 inline으로 그린다', () => {
    render(<PageErrorBoundary error={error} reset={vi.fn()} />)
    expect(props.last).toMatchObject({ code: 500, error, standalone: true })
    render(<SegmentErrorBoundary error={error} reset={vi.fn()} />)
    expect(props.last).toMatchObject({ standalone: false })
  })

  it('unstable_retry가 있으면 그것을, 없으면 reset을 retry로 넘긴다', () => {
    const reset = vi.fn()
    const retry = vi.fn()
    render(<SegmentErrorBoundary error={error} reset={reset} unstable_retry={retry} />)
    expect(props.last?.retry).toBe(retry)
    render(<PageErrorBoundary error={error} reset={reset} />)
    expect(props.last?.retry).toBe(reset)
  })
})
