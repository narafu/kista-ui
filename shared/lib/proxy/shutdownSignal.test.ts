import { EventEmitter } from 'node:events'
import { describe, expect, it } from 'vitest'
import { createShutdownSignal } from './shutdownSignal'

describe('createShutdownSignal', () => {
  it('SIGTERM을 받으면 abort된다', () => {
    const source = new EventEmitter()
    const signal = createShutdownSignal(source)
    expect(signal.aborted).toBe(false)

    source.emit('SIGTERM')

    expect(signal.aborted).toBe(true)
  })

  it('리스너는 한 번만 걸고 다른 신호에는 반응하지 않는다', () => {
    const source = new EventEmitter()
    const signal = createShutdownSignal(source)
    source.emit('SIGINT')
    expect(signal.aborted).toBe(false)
    expect(source.listenerCount('SIGTERM')).toBe(1)

    source.emit('SIGTERM')
    expect(source.listenerCount('SIGTERM')).toBe(0)
  })
})
