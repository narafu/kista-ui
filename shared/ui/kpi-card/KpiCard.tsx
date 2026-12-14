import { cn } from '@shared/lib/utils'
import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

interface Props {
  label: string
  value?: ReactNode
  sub?: ReactNode
  className?: string
  valueClassName?: string
  skeleton?: boolean
}

export function KpiCard({ label, value, sub, className, valueClassName, skeleton = false }: Props) {
  return (
    <div
      className={cn(
        'rounded-xl p-4 sm:p-5 flex flex-col gap-1 bg-card border border-border shadow-card',
        className,
      )}
    >
      <div className="flex items-center justify-between">
        {/* 라벨은 숫자보다 작게 — 모바일에서 라벨이 값과 같은 크기면 핵심 숫자가 눈에 들어오지 않는다.
            uppercase는 영문 약어(pool 등)만 대문자로 바꿔 한글 라벨과 표기가 섞여 쓰지 않는다 */}
        <span className="min-w-0 text-sm font-semibold text-brand-fg-soft">
          {label}
        </span>
      </div>
      <div
        className={cn('text-2xl lg:text-3xl font-bold leading-tight text-foreground', valueClassName)}
      >
        {skeleton ? (
          <Skeleton className="h-7 w-20" />
        ) : value}
      </div>
      {sub && (
        <div className="text-sm text-muted-foreground">
          {sub}
        </div>
      )}
    </div>
  )
}
