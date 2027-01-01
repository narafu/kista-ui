import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withinSeedTimeout } from './withinSeedTimeout'

describe('withinSeedTimeout', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('먼저 끝나면 그 값을 주고 타이머를 남기지 않는다', async () => {
    const onTimeout = vi.fn()
    await expect(withinSeedTimeout(Promise.resolve('ok'), 'fallback', onTimeout)).resolves.toBe('ok')
    expect(vi.getTimerCount()).toBe(0)
    expect(onTimeout).not.toHaveBeenCalled()
  })

  it('실패하면 fallback을 준다', async () => {
    await expect(withinSeedTimeout(Promise.reject(new Error('x')), 'fallback')).resolves.toBe('fallback')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('1.5초를 넘으면 fallback을 주고 onTimeout으로 조회를 멈추게 한다', async () => {
    const onTimeout = vi.fn()
    const result = withinSeedTimeout(new Promise<string>(() => {}), 'fallback', onTimeout)
    await vi.advanceTimersByTimeAsync(1499)
    expect(onTimeout).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await expect(result).resolves.toBe('fallback')
    expect(onTimeout).toHaveBeenCalledTimes(1)
  })
})
