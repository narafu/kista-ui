import type { OrderDirection, OrderStatus, OrderType, Schema } from '@shared/lib/api-schema'

export type AdminUser = Schema<'AdminUserResponse'>

export type AdminStats = Schema<'AdminDashboardResponse'>

// 스펙은 status를 string으로 내보낸다 — 서버 enum 표기 전까지 여기서 좁힌다
export type AdminStrategy = Omit<Schema<'AdminStrategyResponse'>, 'status'> & {
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED'
}

export type AdminAccount = Omit<Schema<'AdminAccountResponse'>, 'strategies'> & { strategies: AdminStrategy[] }

// direction·orderType·status는 스펙이 string이라 좁힌다. status는 필터 없이 Order.status.name()이라 OrderStatus 전체가 온다
export type AdminTrade = Omit<Schema<'AdminTradeResponse'>, 'direction' | 'orderType' | 'status'> & {
  direction: OrderDirection
  orderType: OrderType
  status: OrderStatus
}

export type AdminAuditLog = Schema<'AuditLogResponse'>

export type AdminAnomalyAccount = Schema<'AdminAccountItem'>

export type AdminAnomalies = Schema<'AnomaliesResponse'>

export type AppErrorLog = Schema<'ErrorLogResponse'>
