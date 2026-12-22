// 계좌번호를 입력받는 broker의 형식. 여기 없는 broker(MOCK, MERITZ)는 계좌번호를 받지 않는다
export const ACCOUNT_CONFIG = {
  // 131-01-001931 (XXX-XX-XXXXXX)
  TOSS: {
    label: '계좌번호',
    maxLen: 13,
    placeholder: '131-01-001931',
    pattern: /^\d{3}-\d{2}-\d{6}$/,
    hint: '토스증권 계좌번호 (예: 131-01-001931)',
    // 숫자 11자리 입력 시 3번째·5번째 뒤에 하이픈 자동 삽입
    format: (raw: string) => {
      const digits = raw.replace(/\D/g, '').slice(0, 11)
      if (digits.length <= 3) return digits
      if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`
      return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`
    },
  },
} as const

export function accountNoConfig(broker: string) {
  return broker in ACCOUNT_CONFIG ? ACCOUNT_CONFIG[broker as keyof typeof ACCOUNT_CONFIG] : null
}
