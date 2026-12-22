import type { ReactNode } from 'react'
import { cn } from '@shared/lib/utils'

/**
 * 카드 안 소제목(h3)은 이것 하나다 — 구역 제목(`SectionTitle`, h2) 아래 단계. className에는 배치(flex·gap·여백)만 넣는다.
 * 한글 제목은 대소문자가 없어 uppercase·tracking-widest가 자간만 벌리므로 쓰지 않는다.
 */
export function CardTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn('text-sm font-semibold text-foreground', className)}>{children}</h3>
}
