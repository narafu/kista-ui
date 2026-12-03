import { apiErrorCode, apiInlineMsg } from '@shared/api/errors'
import type { BrokerCode } from './types'

export type CredentialBroker = Exclude<BrokerCode, 'MOCK'>

// 계좌 등록 확인 스텝·키 재등록에서 자격증명 오류(BROKER_CREDENTIAL_INVALID)일 때 짚어줄 입력 항목
export const BROKER_CREDENTIAL: Record<CredentialBroker, { keyLabel: string; secretLabel: string; invalidMessage: string }> = {
  TOSS: { keyLabel: 'Client ID', secretLabel: 'Client Secret', invalidMessage: 'Toss 자격증명 인증에 실패했습니다. Client ID와 Client Secret을 확인하세요.' },
  MERITZ: { keyLabel: 'App Key', secretLabel: 'App Secret', invalidMessage: 'App Key와 App Secret을 다시 확인하세요. 메리츠증권 Open API 포털에서 발급받은 키여야 합니다.' },
}

// 연결 테스트·계좌 등록·키 재등록 실패 문구. 자격증명 오류만 broker별 입력 항목을 짚고, 권한 부족·호출 한도 등 나머지는 서버 필드 문장(fieldErrors)이나 detail을 그대로 쓴다
export function brokerErrorMessage(err: unknown, credentialInvalidMessage: string, fallback: string): string {
  if (apiErrorCode(err) === 'BROKER_CREDENTIAL_INVALID') return credentialInvalidMessage
  return apiInlineMsg(err, fallback)
}
