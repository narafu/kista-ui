import type { OrderDirection, OrderStatus, OrderType, Schema } from '@shared/lib/api-schema'

export type { SkipReason } from '@shared/lib/api-schema'

export type LedgerCheck = Schema<'LedgerCheckSummary'>
export type OrderWarning = Schema<'NextOrderWarning'>
// 서버 판정 경고 코드 — 라벨은 메타 orderPreviewWarningCodes
export type OrderWarningCode = OrderWarning['code']

// 오늘 이미 등록된 주문 — 스펙이 direction·orderType을 string으로 내보낸다. 서버 enum 표기 전까지 좁힌다
export type PlacedOrder = Omit<Schema<'TodayOrderItem'>, 'direction' | 'orderType'> & { direction: OrderDirection; orderType: OrderType }

export type NextOrderPreview = Omit<Schema<'NextOrdersResponse'>, 'todayOrders'> & { todayOrders: PlacedOrder[] }

// 전략 주문 내역 — 스펙이 direction·orderType·status를 string으로 내보낸다. 서버 enum 표기 전까지 좁힌다
export type StrategyOrder = Omit<Schema<'StrategyOrderResponse'>, 'direction' | 'orderType' | 'status'> & {
  direction: OrderDirection
  orderType: OrderType
  status: OrderStatus
}

export type CancelOrdersResult = Schema<'CancelOrdersResponse'>
