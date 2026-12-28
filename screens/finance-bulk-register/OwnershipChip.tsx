'use client'

import { ArrowLeftRight } from 'lucide-react'
import { FOCUS_RING } from '@shared/ui/focusRing'
import { cn } from '@shared/lib/utils'

/**
 * 줄을 등록할 곳(개인·그룹) — 지금 값만 보이고 누르면 다른 쪽으로 바뀐다.
 * 원본의 소유가 기본값이라 거의 바꾸지 않는 값이다. 두 칸 토글을 줄마다 두면 계좌명·금액보다 먼저 보여 작은 칩으로 둔다.
 */
export function OwnershipChip({ rowLabel, shared, changed, onChange }: {
  rowLabel: string
  shared: boolean
  // 원본과 다른 곳으로 바꾼 줄 — 바꾼 금액과 같은 테두리로 표시한다
  changed: boolean
  onChange: (shared: boolean) => void
}) {
  return (
    // 모양은 작아도 모바일에서 누르는 높이는 40px을 지킨다
    <button
      type="button"
      // 이름은 고정하고 상태로 알린다 — 이름을 바꾸면 스크린 리더가 바뀐 값을 읽지 않을 수 있다
      role="switch"
      aria-checked={shared}
      aria-label={`${rowLabel} 그룹으로 등록`}
      title={shared ? '개인으로 바꾸기' : '그룹으로 바꾸기'}
      onClick={() => onChange(!shared)}
      className={cn('group flex min-h-10 shrink-0 items-center rounded-full lg:min-h-9', FOCUS_RING)}
    >
      <span
        data-changed={changed || undefined}
        className={cn(
          'inline-flex h-7 items-center gap-1 rounded-full border border-transparent px-2 text-xs font-medium transition-colors group-hover:border-border data-[changed]:border-brand-fg-soft',
          shared ? 'bg-info-bg text-info' : 'bg-muted text-foreground',
        )}
      >
        {shared ? '그룹' : '개인'}
        <ArrowLeftRight aria-hidden className="size-3" />
      </span>
    </button>
  )
}
