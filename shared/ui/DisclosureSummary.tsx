import type { ReactNode } from 'react'
import { cn } from '@shared/lib/utils'
import { FOCUS_RING } from '@shared/ui/focusRing'

/** `<details className="group">`의 여닫는 줄 — 화살표 회전과 모바일 터치 높이(40px)를 한곳에서 정한다. */
export function DisclosureSummary({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <summary
      className={cn(
        'flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-bold text-muted-foreground select-none hover:text-foreground lg:min-h-0 [&::-webkit-details-marker]:hidden',
        FOCUS_RING,
        className,
      )}
    >
      <span aria-hidden className="transition-transform group-open:rotate-90">▸</span>
      {children}
    </summary>
  )
}
