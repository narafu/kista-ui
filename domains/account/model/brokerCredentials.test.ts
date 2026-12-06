import { describe, expect, it } from 'vitest'
import { ApiError } from '@shared/api/errors'
import { brokerErrorMessage } from './brokerCredentials'

function apiError(status: number, code: string, detail = '서버 메시지') {
  return new ApiError(status, { code, detail })
}

describe('brokerErrorMessage', () => {
  it('자격증명 오류는 호출부가 넘긴 broker별 문구를 쓴다', () => {
    expect(brokerErrorMessage(apiError(422, 'BROKER_CREDENTIAL_INVALID'), '키를 확인하세요.', '실패'))
      .toBe('키를 확인하세요.')
  })

  it('권한 부족·호출 제한은 서버 detail을 그대로 쓴다', () => {
    expect(brokerErrorMessage(apiError(422, 'BROKER_PERMISSION_DENIED', '증권사 API 키에 필요한 권한이 없습니다.'), 'x', '실패')).toBe('증권사 API 키에 필요한 권한이 없습니다.')
    expect(brokerErrorMessage(apiError(429, 'BROKER_RATE_LIMITED', '증권사 API 호출 한도를 초과했습니다. 잠시 후 다시 시도해주세요.'), 'x', '실패')).toContain('잠시 후')
  })

  it('그 외 코드는 서버 detail을 쓰고, detail이 없으면 fallback을 쓴다', () => {
    expect(brokerErrorMessage(apiError(409, 'DUPLICATE_ACCOUNT', '이미 등록된 계좌입니다.'), 'x', '실패'))
      .toBe('이미 등록된 계좌입니다.')
    expect(brokerErrorMessage(new Error('network'), 'x', '실패')).toBe('실패')
  })
})
