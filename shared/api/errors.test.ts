import { describe, expect, it } from 'vitest'
import { ApiError, apiErrorCode, apiMsg } from './errors'

describe('apiMsg', () => {
  it('ApiError body의 detail을 우선 사용하고, detail이 없으면 message를 사용한다', () => {
    expect(apiMsg(new ApiError(400, { detail: 'detail msg', message: 'other msg' }), 'fallback')).toBe('detail msg')
    expect(apiMsg(new ApiError(400, { message: 'other msg' }), 'fallback')).toBe('other msg')
  })

  it('detail/message가 없거나 ApiError가 아니면 fallback을 반환한다', () => {
    expect(apiMsg(new ApiError(400, {}), 'fallback')).toBe('fallback')
    expect(apiMsg(new ApiError(400, null), 'fallback')).toBe('fallback')
    expect(apiMsg(new Error('not api error'), 'fallback')).toBe('fallback')
  })
})

describe('apiErrorCode', () => {
  it('ApiError body의 문자열 code만 반환한다', () => {
    expect(apiErrorCode(new ApiError(409, { code: 'DUPLICATE_ACCOUNT', detail: 'x' }))).toBe('DUPLICATE_ACCOUNT')
    expect(apiErrorCode(new ApiError(409, { detail: 'x' }))).toBeUndefined()
    expect(apiErrorCode(new ApiError(500, null))).toBeUndefined()
    expect(apiErrorCode(new Error('x'))).toBeUndefined()
  })
})
