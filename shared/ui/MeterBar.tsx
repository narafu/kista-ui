import { cn } from '@shared/lib/utils'

// 비율 막대(회색 트랙 + 채움). 폭·배치는 className, 채움 색은 color(런타임 색) 또는 fillClassName으로 준다
export function MeterBar({ percent, color, className, fillClassName }: { percent: number; color?: string; className?: string; fillClassName?: string }) {
  return (
    <span className={cn('block h-2 overflow-hidden rounded-full bg-muted', className)}>
      <span
        className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', fillClassName)}
        style={{ width: `${percent}%`, backgroundColor: color }}
      />
    </span>
  )
}
