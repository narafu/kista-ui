import type { PeriodQuery } from '@shared/lib/date-range'
import type { BrokerCode, OrderDirection, OrderStatus, Schema, StrategyType, UserStatus } from '@shared/lib/api-schema'

export type AdminUser = Schema<'AdminUserResponse'>

export type AdminStats = Schema<'AdminDashboardResponse'>

export type AdminStrategy = Schema<'AdminStrategyResponse'>

export type AdminAccount = Schema<'AdminAccountResponse'>

export type AdminTrade = Schema<'AdminTradeResponse'>

export type AdminAuditLog = Schema<'AuditLogResponse'>

export type AdminAnomalyAccount = Schema<'AdminAccountItem'>

export type AdminAnomalies = Schema<'AnomaliesResponse'>

export type AppErrorLog = Schema<'ErrorLogResponse'>

// 페이지형 목록 공통 — 기간은 range 또는 from·to(KST 양끝 포함), size는 서버 1~200(생략 시 50)
interface ListRange extends PeriodQuery {
  size?: number
}

export interface AdminUsersQueryParams extends ListRange {
  status?: UserStatus
}

export interface AdminTradesQueryParams extends ListRange {
  userId?: string
  accountId?: string
  strategyId?: string
  direction?: OrderDirection
  status?: OrderStatus
}

export interface AdminAccountsQueryParams extends ListRange {
  userId?: string
  broker?: BrokerCode
  strategyType?: StrategyType
}

export type AdminLogsQueryParams = ListRange
