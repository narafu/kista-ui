import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { cn } from '@shared/lib/utils'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

/**
 * 라벨 옆 (i) 설명 버튼 — 정의·산식처럼 긴 설명을 눌러서 본다.
 * 보이는 크기는 라벨 줄에 맞춰 24px로 두고, 터치 영역은 after로 44px까지 넓힌다(스위치·체크박스와 같은 방식).
 */
export function InfoPopover({ label, children, contentClassName }: { label: string; children: ReactNode; contentClassName?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${label} 설명`}
        className="relative inline-flex size-6 -my-1 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors after:absolute after:-inset-2.5"
      >
        <Info className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent className={cn('text-sm leading-relaxed', contentClassName)}>{children}</PopoverContent>
    </Popover>
  )
}
