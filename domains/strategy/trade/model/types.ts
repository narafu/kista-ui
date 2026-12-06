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



export type DailyTransaction = Schema<'ItemDto'>

export type DayTradeSummary = Schema<'DayDto'>

export type DailyTransactionResult = Omit<Schema<'DailyTransactionResponse'>, 'items' | 'byDate'> & {
  items: DailyTransaction[]
  byDate: DayTradeSummary[]
}
