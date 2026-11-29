import type { Schema } from '@shared/lib/api-schema'

export type { SkipReason } from '@shared/lib/api-schema'

export type LedgerCheck = Schema<'LedgerCheckSummary'>
export type OrderWarning = Schema<'NextOrderWarning'>
// 서버 판정 경고 코드 — 라벨은 메타 orderPreviewWarningCodes
export type OrderWarningCode = OrderWarning['code']

export type NextOrderPreview = Schema<'NextOrdersResponse'>

export type StrategyOrder = Schema<'StrategyOrderResponse'>

export type CancelOrdersResult = Schema<'CancelOrdersResponse'>
