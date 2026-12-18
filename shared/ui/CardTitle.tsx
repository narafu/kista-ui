import type { ReactNode } from 'react'
import { cn } from '@shared/lib/utils'

/**
 * 카드 안 제목 — 대시보드 달력·공포탐욕·시장 차트 카드가 같은 모양과 제목 태그(h3)를 쓰게 한다.
 * 한글 제목은 대소문자가 없어 uppercase·tracking-widest가 자간만 벌리므로 쓰지 않는다.
 */
export function CardTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn('text-sm font-semibold text-foreground', className)}>{children}</h3>
}
