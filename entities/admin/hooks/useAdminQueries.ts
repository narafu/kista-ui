'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useCursorInfiniteQuery } from '@shared/lib/query'
import {
  approveAdminUser,
  rejectAdminUser,
  changeAdminUserRole,
  deleteAdminUser,
  listAdminAccounts,
  listAdminAuditLogs,
  listAdminStrategies,
  listAdminTrades,
  listAdminUserAccounts,
  listAdminUsers,
  updateAdminStrategyStatus,
} from '../api'
import type { AdminStrategy } from '../model/types'
import type { UserRole } from '@shared/lib/api-schema'
import { apiMsg } from '@shared/lib/api-client'
import type { AdminAccountsQueryParams, AdminLogsQueryParams, AdminTradesQueryParams, AdminUsersQueryParams } from '../model/queryKeys'
import { adminKeys } from '../model/queryKeys'
import { adminStatsQueryOptions } from '../model/queryOptions'

// 드롭다운 후보는 첫 페이지 하나만 받는다 — 서버 size 상한
const OPTIONS_PAGE_SIZE = 200

export function useAdminUsersQuery(params: AdminUsersQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: adminKeys.users(params),
    fetchPage: (cursor) => listAdminUsers({ ...params, cursor }),
  })
}

// 필터 드롭다운용 사용자 후보(가입일 내림차순 첫 200명).
// ponytail: 첫 페이지만 — 사용자가 200명을 넘으면 검색형 선택으로 바꾼다
export function useAdminUserOptionsQuery() {
  return useQuery({
    queryKey: adminKeys.userOptions(),
    queryFn: async () => (await listAdminUsers({ size: OPTIONS_PAGE_SIZE })).items,
  })
}

export function useAdminStatsQuery() {
  return useQuery(adminStatsQueryOptions())
}

export function useAdminTradesQuery(params: AdminTradesQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: adminKeys.trades(params),
    fetchPage: (cursor) => listAdminTrades({ ...params, cursor }),
  })
}

export function useAdminAccountsQuery(params: AdminAccountsQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: adminKeys.accounts(params),
    fetchPage: (cursor) => listAdminAccounts({ ...params, cursor }),
  })
}

export function useAdminAuditLogsQuery(params: AdminLogsQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: adminKeys.auditLogs(params),
    fetchPage: (cursor) => listAdminAuditLogs({ ...params, cursor }),
  })
}

// 사용자 선택 → 계좌 → 전략 순으로 이어지는 드롭다운 체인. `enabled`로 선행 선택이 비었을 때 조회 자체를 막는다
export function useAdminAccountsByUserQuery(userId: string) {
  return useQuery({
    queryKey: adminKeys.userAccounts(userId),
    queryFn: () => listAdminUserAccounts(userId),
    enabled: !!userId,
  })
}

export function useAdminStrategiesByAccountQuery(accountId: string) {
  return useQuery({
    queryKey: adminKeys.strategiesByAccount(accountId),
    queryFn: () => listAdminStrategies(accountId),
    enabled: !!accountId,
  })
}

export function useUpdateAdminStrategyStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ accountId, strategyId, status }: { accountId: string; strategyId: string; status: AdminStrategy['status'] }) =>
      updateAdminStrategyStatus(accountId, strategyId, status),
    // 계좌 현황 목록도 계좌별 전략 상태 배지를 싣는다
    onSuccess: (_result, { accountId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.strategiesByAccount(accountId) }),
        queryClient.invalidateQueries({ queryKey: adminKeys.accountsRoot() }),
      ]),
    onError: (err) => toast.error(apiMsg(err, '전략 상태 변경에 실패했습니다.')),
  })
}

// 사용자 목록은 페이지형이라 캐시가 전량이 아니다 — 직접 고치지 않고 목록(드롭다운 후보 포함)과 통계를 다시 받는다
function useAdminUserMutation<V>(
  mutationFn: (variables: V) => Promise<void>,
  errorFallback: string,
  queryKeys: readonly (readonly unknown[])[] = [adminKeys.usersRoot(), adminKeys.stats()],
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    onError: (err) => toast.error(apiMsg(err, errorFallback)),
  })
}

export function useApproveUserMutation() {
  return useAdminUserMutation(approveAdminUser, '승인 처리에 실패했습니다.')
}

export function useRejectUserMutation() {
  return useAdminUserMutation(rejectAdminUser, '거절 처리에 실패했습니다.')
}

export function useChangeUserRoleMutation() {
  return useAdminUserMutation(
    ({ userId, role }: { userId: string; role: UserRole }) => changeAdminUserRole(userId, role),
    '역할 변경에 실패했습니다.',
  )
}

export function useDeleteAdminUserMutation() {
  // 탈퇴는 그 사용자의 계좌·거래도 사라지므로 admin 캐시 전체를 다시 받는다
  return useAdminUserMutation(deleteAdminUser, '회원 탈퇴에 실패했습니다.', [adminKeys.all])
}
