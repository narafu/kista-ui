import type { ReactNode } from 'react'
import { cn } from '@shared/lib/utils'

// 이 화면에서 바꿀 수 없는 값(유형·분할 수·종목·예수금)의 상자, 등록·수정·백테스트 폼이 함께 쓴다 — 입력칸과 모서리는 같고 바탕을 채워 구분한다
export function ReadOnlyBox({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('rounded-lg border border-border bg-muted px-[14px] py-3', className)}>{children}</div>
}
