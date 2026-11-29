export interface TradeEvent {
  kind: 'BUY' | 'SELL' | 'INFO' | 'FAIL'
  ticker: string
  quantity?: number
  price?: number
  currency?: Currency | null // price 통화 — 없으면 USD(주식)로 본다
  amount?: number
  time: string
  accountNickname: string
  message?: string
}

export type { OrderDirection } from '@shared/lib/api-schema'
import type { Currency, Schema } from '@shared/lib/api-schema'

export type CycleHistoryItem = Schema<'CycleHistoryResponse'>

export type CycleHistoryPage = Schema<'CursorPageCycleHistoryResponse'>

export type PortfolioSummary = Schema<'PortfolioSummaryResponse'>

// 스펙의 currency enum에 JPY가 있어 UI Currency(USD|KRW)로 좁힌다
export type DailyTransaction = Omit<Schema<'ItemDto'>, 'currency'> & { currency: Currency }

/** 하루·한 통화의 체결 합계 — 통화가 다른 금액은 합치지 않는다(서버 계산) */
export type CurrencyTradeSummary = Omit<Schema<'CurrencyDto'>, 'currency'> & { currency: Currency }

export type DayTradeSummary = Omit<Schema<'DayDto'>, 'byCurrency'> & { byCurrency: CurrencyTradeSummary[] }

export type DailyTransactionResult = Omit<Schema<'DailyTransactionResponse'>, 'items' | 'byDate'> & {
  items: DailyTransaction[]
  byDate: DayTradeSummary[]
}
