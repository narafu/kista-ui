import type { Account } from './types'

// 테스트 전용 — AccountResponse 빌더. 변형은 호출부의 over로 준다
export const account = (over: Partial<Account> = {}): Account => ({
  id: 'a1', nickname: '메인', broker: 'TOSS', currency: 'USD', accountNoMasked: '****1234',
  apiKeyExpiry: { status: 'OK', expiresOn: null, daysLeft: null },
  ...over,
})
