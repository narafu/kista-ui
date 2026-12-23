'use client'

import { $api } from '@shared/api/client'
import { userLabel } from '../model/userLabel'

export interface AdminUserOption {
  id: string
  label: string
}

// 관리자 필터의 사용자 선택 후보 — 가입일 내림차순 첫 200명(서버 size 상한).
// 후보 밖 사용자가 URL로 들어와도 select 라벨이 비지 않게 선택된 id를 항목으로 더한다.
// ponytail: 첫 페이지만 — 사용자가 200명을 넘으면 검색형 선택으로 바꾼다
export function useAdminUserOptions(selectedId?: string): AdminUserOption[] {
  const { data } = $api.useQuery('get', '/api/admin/users', { params: { query: { size: 200 } } })
  const options = (data?.items ?? []).map((user) => ({ id: user.id, label: userLabel(user.nickname, user.id) }))
  return selectedId && !options.some((o) => o.id === selectedId) ? [...options, { id: selectedId, label: selectedId }] : options
}
