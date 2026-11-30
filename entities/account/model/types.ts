export type { BrokerCode } from '@shared/lib/api-schema'
import type { Currency, Schema } from '@shared/lib/api-schema'

export type Account = Schema<'AccountResponse'>


export type AccountRequest = Schema<'AccountRequest'>

/** 계좌 원장 합산 — 금액은 모두 계좌 통화. evaluation은 시세·잔고 조회 실패 시 null */
export type AccountLedgerTotals = Omit<Schema<'AccountLedgerTotalsResponse'>, 'currency'> & { currency: Currency }
