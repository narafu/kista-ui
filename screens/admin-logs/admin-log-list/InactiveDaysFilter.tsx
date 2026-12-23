'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { DEFAULT_INACTIVE_DAYS, INACTIVE_DAYS_OPTIONS, type InactiveDays } from './inactiveDays'

export function InactiveDaysFilter({ current }: { current: InactiveDays }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  function navigate(days: InactiveDays) {
    const params = new URLSearchParams(searchParams.toString())
    if (days === DEFAULT_INACTIVE_DAYS) params.delete('anoDays')
    else params.set('anoDays', String(days))
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  return (
    <SegmentedToggle
      aria-label="비활성 기준"
      options={INACTIVE_DAYS_OPTIONS.map((days) => ({ value: days, label: `${days}일` }))}
      value={current}
      onChange={navigate}
    />
  )
}
