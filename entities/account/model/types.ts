export type { BrokerCode } from '@shared/lib/api-schema'
import type { BrokerCode, Schema } from '@shared/lib/api-schema'


// 스펙이 broker를 string으로 내보낸다 — 서버 enum 표기 전까지 BrokerCode로 좁힌다
export type Account = Omit<Schema<'AccountResponse'>, 'broker'> & { broker: BrokerCode }

export type CredentialsRequest = Schema<'CredentialsRequest'>

export type AccountRequest = Schema<'AccountRequest'>
