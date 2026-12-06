'use client'

import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { UserStatus } from '@domains/user/model/types'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'

const ALL = 'ALL'
const STATUSES: UserStatus[] = ['PENDING', 'ACTIVE', 'REJECTED']

// 상태 필터 — URL ?status=로 두고 서버 목록 쿼리(status)로 보낸다. 라벨은 서버 메타 userStatuses.
export function AdminUserStatusFilter({ current }: { current?: UserStatus }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { labelOf } = useMeta()

  function navigate(value: UserStatus | typeof ALL) {
    const params = new URLSearchParams(searchParams.toString())
    if (value === ALL) params.delete('status')
    else params.set('status', value)
    const qs = params.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname)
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
