import { z } from 'zod'
import type { AppForm } from '@shared/ui/form/useAppForm'
import { isKeyOnlyBroker, isMockBroker } from '@shared/lib/api-schema'
import { accountNoConfig } from '../model/accountNo'
import { kstTomorrow } from '../model/apiKeyExpiry'
import { BROKER_CREDENTIAL, type CredentialBroker } from '../model/brokerCredentials'
import type { AccountRequest, BrokerCode } from '../model/types'

const MIN_KEY_LENGTH = 10

// 검사는 broker를 보는 superRefine 하나에 모은다 — 받는 칸과 형식이 broker마다 다르다(MOCK은 키를, MERITZ는 계좌번호를 받지 않는다).
// 단계 "다음"은 trigger([그 단계 칸])라 다른 단계의 빈 칸은 그 단계를 막지 않는다
export const createAccountSchema = z.object({
  broker: z.string(),
  apiKey: z.string(),
  apiSecret: z.string(),
  accountNo: z.string(),
  nickname: z.string(),
  apiKeyExpiresOn: z.string(), // 만료일이 추정값인 broker에서만 입력받는다('' = 미입력)
}).superRefine((v, ctx) => {
  const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  if (!v.nickname.trim()) issue('nickname', '계좌 별칭을 입력하세요.')
  if (v.broker in BROKER_CREDENTIAL) {
    const { keyLabel, secretLabel } = BROKER_CREDENTIAL[v.broker as CredentialBroker]
    if (v.apiKey.trim().length < MIN_KEY_LENGTH) issue('apiKey', `유효한 ${keyLabel}를 입력하세요.`)
    if (v.apiSecret.trim().length < MIN_KEY_LENGTH) issue('apiSecret', `유효한 ${secretLabel}을 입력하세요.`)
  }
  const account = accountNoConfig(v.broker)
  if (account && !account.pattern.test(v.accountNo)) issue('accountNo', `올바른 계좌번호 형식으로 입력하세요. (예: ${account.placeholder})`)
  if (v.apiKeyExpiresOn && v.apiKeyExpiresOn < kstTomorrow()) issue('apiKeyExpiresOn', '내일 이후 날짜를 입력하세요.')
})

// 증권사 화면에서 복사한 키 앞뒤의 공백을 뺀다 — 서버는 받은 그대로 증권사에 보내 인증에 실패한다. 연결 테스트와 등록이 함께 쓴다
export const trimmedKeys = ({ apiKey, apiSecret }: Pick<StepData, 'apiKey' | 'apiSecret'>) => ({ apiKey: apiKey.trim(), apiSecret: apiSecret.trim() })

export type StepData = z.infer<typeof createAccountSchema>
export type StepForm = AppForm<StepData>
export type StepField = keyof StepData
// 확인 단계에서 항목을 고치러 돌아갈 단계. 증권사는 바꾸면 키·계좌번호를 비우므로 여기서 다루지 않고 '이전'으로만 간다
export type EditTarget = 'api' | 'account'

export const EMPTY_STEP_DATA: StepData = { broker: '', apiKey: '', apiSecret: '', accountNo: '', nickname: '', apiKeyExpiresOn: '' }

// takesExpiry: 만료일이 추정값이라 사용자가 실제 만료일을 넣을 수 있는 broker인지(메타)
export function toAccountRequest(v: StepData, takesExpiry: boolean): AccountRequest {
  const broker = v.broker as BrokerCode
  const nickname = v.nickname.trim()
  if (isMockBroker(broker)) return { nickname, broker }
  const { apiKey, apiSecret } = trimmedKeys(v)
  return {
    nickname,
    appKey: apiKey,
    secretKey: apiSecret,
    ...(isKeyOnlyBroker(broker) ? {} : { accountNo: v.accountNo }),
    ...(takesExpiry && v.apiKeyExpiresOn ? { apiKeyExpiresOn: v.apiKeyExpiresOn } : {}),
    broker,
  }
}
