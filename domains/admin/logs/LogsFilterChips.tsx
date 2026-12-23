'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { cn } from '@shared/lib/utils'
import { FOCUS_RING } from '@shared/ui/focusRing'

const FILTERS = [
  { type: 'all',     label: '전체' },
  { type: 'anomaly', label: '이상 징후' },
  { type: 'error',   label: '오류 로그' },
  { type: 'audit',   label: '관리자 로그' },
] as const

const PRESERVE_KEYS = [
  'anoDays',
  'errRange', 'errFrom', 'errTo',
  'audRange', 'audFrom', 'audTo',
]

export function LogsFilterChips() {
  const searchParams = useSearchParams()
  const active = searchParams.get('type') ?? 'all'

  function buildHref(type: string) {
    const params = new URLSearchParams()
    if (type !== 'all') params.set('type', type)
    for (const key of PRESERVE_KEYS) {
      const v = searchParams.get(key)
      if (v) params.set(key, v)
    }
    const qs = params.toString()
    return qs ? `/admin/logs?${qs}` : '/admin/logs'
  }

  return (
    <div className="flex gap-1.5 sm:gap-2 flex-wrap">
      {FILTERS.map(({ type, label }) => (
        <Link
          key={type}
          href={buildHref(type)}
          aria-current={active === type ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-10 items-center rounded-full px-2.5 text-sm font-medium transition-colors sm:px-3 lg:min-h-9',
            FOCUS_RING,
            active === type
              ? 'border border-rose-200 bg-rose-50 text-brand-fg-soft'
              : 'border border-transparent bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground',
          )}
        >
          {label}
        </Link>
      ))}
    </div>
  )
}
