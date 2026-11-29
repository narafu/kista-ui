import type { UserStatus } from '@shared/lib/api-schema'

// 페이지형 목록 공통 — 날짜는 KST 양끝 포함, size는 서버 1~200(생략 시 50)
interface ListRange {
  from?: string
  to?: string
  size?: number
}

export interface AdminUsersQueryParams extends ListRange {
  status?: UserStatus
}

export interface AdminTradesQueryParams extends ListRange {
  userId?: string
  accountId?: string
  strategyId?: string
}

export interface AdminAccountsQueryParams extends ListRange {
  userId?: string
  broker?: string
  strategyType?: string
}

export type AdminLogsQueryParams = ListRange

export const adminKeys = {
  all: ['admin'] as const,
  // 승인·거절·삭제·설정 저장이 이 루트를 무효화한다 — 목록과 드롭다운 후보가 함께 갱신된다
  usersRoot: () => [...adminKeys.all, 'users'] as const,
  users: (params: AdminUsersQueryParams = {}) => [
    ...adminKeys.usersRoot(),
    'list',
    params.status ?? 'ALL',
    params.from ?? '',
    params.to ?? '',
    params.size ?? '',
  ] as const,
  // 드롭다운 후보(첫 페이지 하나) — 무한 쿼리 목록과 데이터 모양이 달라 키를 나눈다
  userOptions: () => [...adminKeys.usersRoot(), 'options'] as const,
  userAccounts: (userId: string) => [...adminKeys.all, 'user-accounts', userId] as const,
  stats: () => [...adminKeys.all, 'stats'] as const,
  trades: (params: AdminTradesQueryParams = {}) => [
    ...adminKeys.all,
    'trades',
    params.from ?? '',
    params.to ?? '',
    params.userId ?? '',
    params.accountId ?? '',
    params.strategyId ?? '',
    params.size ?? '',
  ] as const,
  accountsRoot: () => [...adminKeys.all, 'accounts'] as const,
  accounts: (params: AdminAccountsQueryParams = {}) => [
    ...adminKeys.accountsRoot(),
    params.from ?? '',
    params.to ?? '',
    params.userId ?? '',
    params.broker ?? '',
    params.strategyType ?? '',
    params.size ?? '',
  ] as const,
  strategiesByAccountRoot: () => [...adminKeys.all, 'strategies-by-account'] as const,
  strategiesByAccount: (accountId: string) => [...adminKeys.strategiesByAccountRoot(), accountId] as const,
  auditLogs: (params: AdminLogsQueryParams = {}) => [...adminKeys.all, 'audit-logs', params.from ?? '', params.to ?? '', params.size ?? ''] as const,
  errorLogsRoot: () => [...adminKeys.all, 'error-logs'] as const,
  errorLogs: (params: AdminLogsQueryParams = {}) => [...adminKeys.errorLogsRoot(), params.from ?? '', params.to ?? '', params.size ?? ''] as const,
}
