import type { Schema } from '@shared/lib/api-schema'

export type AdminUser = Schema<'AdminUserResponse'>

export type AdminStats = Schema<'AdminDashboardResponse'>

export type AdminStrategy = Schema<'AdminStrategyResponse'>

export type AdminAccount = Schema<'AdminAccountResponse'>

export type AdminTrade = Schema<'AdminTradeResponse'>

export type AdminAuditLog = Schema<'AuditLogResponse'>

export type AdminAnomalyAccount = Schema<'AdminAccountItem'>

export type AdminAnomalies = Schema<'AnomaliesResponse'>

export type AppErrorLog = Schema<'ErrorLogResponse'>
