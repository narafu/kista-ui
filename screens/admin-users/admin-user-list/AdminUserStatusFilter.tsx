'use client'

import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { UserStatus } from '@domains/user/model/types'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'

const ALL = 'ALL'
const STATUSES: UserStatus[] = ['PENDING', 'ACTIVE', 'REJECTED']

// 상태 필터 — 값은 호출부가 URL ?status=(useUrlState)로 들고 서버 목록 쿼리(status)로 보낸다. 라벨은 서버 메타 userStatuses.
export function AdminUserStatusFilter({ current, onChange }: { current?: UserStatus; onChange: (status: UserStatus | undefined) => void }) {
  const { labelOf } = useMeta()

  function navigate(value: UserStatus | typeof ALL) {
    onChange(value === ALL ? undefined : value)
  }

  return (
    <SegmentedToggle<UserStatus | typeof ALL>
      aria-label="상태"
      options={[{ value: ALL, label: '전체' }, ...STATUSES.map((s) => ({ value: s, label: labelOf('userStatuses', s) }))]}
      value={current ?? ALL}
      onChange={navigate}
    />
  )
}
