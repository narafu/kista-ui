import { describe, expect, it } from 'vitest'
import { toClientErrorInput } from './toClientErrorInput'

// kista-api ClientErrorLogRequest 한도 — 하나라도 넘으면 리포트 전체가 400으로 거절된다
describe('toClientErrorInput — context 서버 한도', () => {
  it('값은 500자, 키는 100자로 자른다', () => {
    const { context } = toClientErrorInput(new Error('x'), { pathname: 'v'.repeat(501), ['k'.repeat(101)]: 'long-key' })
    expect(context).toEqual({ pathname: 'v'.repeat(500), ['k'.repeat(100)]: 'long-key' })
  })

  it('20개까지만 보내고, 넘쳐도 digest는 남긴다', () => {
    const many = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${i}`, 'v']))
    const { context } = toClientErrorInput(Object.assign(new Error('x'), { digest: 'd1' }), many)
    expect(Object.keys(context!)).toHaveLength(20)
    expect(context).toMatchObject({ digest: 'd1', k0: 'v' })
  })

  it('값이 없는 항목은 개수에 넣지 않는다', () => {
    const empty = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`k${i}`, undefined]))
    expect(toClientErrorInput(new Error('x'), { ...empty, source: 'window' }).context).toEqual({ source: 'window' })
  })
})
