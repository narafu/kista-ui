import { apiFetch, clientFetch, fetchEither, jsonBody } from '@shared/lib/api-client'
import { buildQueryString } from '@shared/lib/query-string'
import type { CursorPage } from '@shared/lib/query'
import type {
  AdminUser,
  AdminStats,
  AdminAccount,
  AdminAuditLog,
  AdminAnomalies,
  AppErrorLog,
  AdminStrategy,
  AdminTrade,
} from '../model/types'
import type { AdminAccountsQueryParams, AdminLogsQueryParams, AdminTradesQueryParams, AdminUsersQueryParams } from '../model/queryKeys'
import type { UserRole } from '@shared/lib/api-schema'

type Cursor = { cursor?: string }

// 관리자 페이지형 목록(CursorPage) — 정렬은 서버 고정, 커서는 같은 조건에서만 유효하다
export async function listAdminUsers(params: AdminUsersQueryParams & Cursor = {}): Promise<CursorPage<AdminUser>> {
  return clientFetch<CursorPage<AdminUser>>(`/api/admin/users${buildQueryString({ ...params })}`)
}

// 드롭다운용 전량형 — 그 사용자의 삭제 안 된 계좌
export async function listAdminUserAccounts(userId: string): Promise<AdminAccount[]> {
  const { items } = await clientFetch<{ items: AdminAccount[] }>(`/api/admin/users/${userId}/accounts`)
  return items
}

export async function listAdminTrades(params: AdminTradesQueryParams & Cursor = {}): Promise<CursorPage<AdminTrade>> {
  return clientFetch<CursorPage<AdminTrade>>(`/api/admin/trades${buildQueryString({ ...params })}`)
}

export async function approveAdminUser(userId: string): Promise<void> {
  await clientFetch<void>(`/api/admin/users/${userId}/status`, jsonBody('PATCH', { status: 'ACTIVE' }))
}

export async function rejectAdminUser(userId: string): Promise<void> {
  await clientFetch<void>(`/api/admin/users/${userId}/status`, jsonBody('PATCH', { status: 'REJECTED' }))
}

export async function changeAdminUserRole(userId: string, role: UserRole): Promise<void> {
  await clientFetch<void>(`/api/admin/users/${userId}/role`, jsonBody('PATCH', { role }))
}

export async function deleteAdminUser(userId: string): Promise<void> {
  await clientFetch<void>(`/api/admin/users/${userId}`, { method: 'DELETE' })
}

export async function getAdminStats(token?: string): Promise<AdminStats> {
  return fetchEither<AdminStats>('/api/admin/dashboard/stats', { method: 'GET' }, token)
}

export async function listAdminAccounts(params: AdminAccountsQueryParams & Cursor = {}): Promise<CursorPage<AdminAccount>> {
  return clientFetch<CursorPage<AdminAccount>>(`/api/admin/accounts${buildQueryString({ ...params })}`)
}

export async function listAdminStrategies(accountId: string): Promise<AdminStrategy[]> {
  const { items } = await clientFetch<{ items: AdminStrategy[] }>(`/api/admin/accounts/${accountId}/strategies`)
  return items
}

export async function updateAdminStrategyStatus(accountId: string, strategyId: string, status: AdminStrategy['status']): Promise<void> {
  await clientFetch<void>(
    `/api/admin/accounts/${accountId}/strategies/${strategyId}/status`,
    jsonBody('PATCH', { status }),
  )
}

export async function listAdminAuditLogs(params: AdminLogsQueryParams & Cursor = {}): Promise<CursorPage<AdminAuditLog>> {
  return clientFetch<CursorPage<AdminAuditLog>>(`/api/admin/logs/audit${buildQueryString({ ...params })}`)
}

export async function getAdminAnomalies(token: string, inactiveDays?: number, from?: string, to?: string): Promise<AdminAnomalies> {
  const query = buildQueryString({ inactiveDays, from, to })
  return apiFetch<AdminAnomalies>(`/api/admin/logs/anomalies${query}`, { method: 'GET' }, token)
}

// 처리 안 된 오류만 — 건수 상한 없음
export async function listAdminErrorLogs(params: AdminLogsQueryParams & Cursor = {}): Promise<CursorPage<AppErrorLog>> {
  return clientFetch<CursorPage<AppErrorLog>>(`/api/admin/logs/errors${buildQueryString({ ...params })}`)
}

export async function softDeleteAdminErrorLog(id: string): Promise<void> {
  await clientFetch<void>(`/api/admin/logs/errors/${id}`, { method: 'DELETE' })
}
