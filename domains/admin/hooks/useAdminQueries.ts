'use client'

import { api } from '@shared/api/client'
import { useCursorInfiniteQuery } from '@shared/lib/query/useCursorInfiniteQuery'
import type { AdminAccountsQueryParams, AdminLogsQueryParams, AdminTradesQueryParams, AdminUsersQueryParams } from '../model/types'

// 관리자 커서 목록 — 키는 $api 경로 키 모양이라 전역 무효화(/api/admin/<리소스>)가 닿는다. 정렬은 서버 고정, 커서는 같은 조건에서만 유효하다.
// (단건·전량 조회와 init이 같아도 키 끝의 'infinite'로 갈라진다)
export function useAdminUsersQuery(params: AdminUsersQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/admin/users', { params: { query: params } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/admin/users', { params: { query: { ...params, cursor } } })).data!,
  })
}

export function useAdminTradesQuery(params: AdminTradesQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/admin/trades', { params: { query: params } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/admin/trades', { params: { query: { ...params, cursor } } })).data!,
  })
}

export function useAdminAccountsQuery(params: AdminAccountsQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/admin/accounts', { params: { query: params } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/admin/accounts', { params: { query: { ...params, cursor } } })).data!,
  })
}

export function useAdminAuditLogsQuery(params: AdminLogsQueryParams = {}) {
  return useCursorInfiniteQuery({
    queryKey: ['get', '/api/admin/logs/audit', { params: { query: params } }, 'infinite'],
    fetchPage: async (cursor) => (await api.GET('/api/admin/logs/audit', { params: { query: { ...params, cursor } } })).data!,
  })
}
