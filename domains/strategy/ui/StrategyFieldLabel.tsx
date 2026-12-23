import { cn } from '@shared/lib/utils'

// 전략 폼 라벨 — 칸(htmlFor 있음)은 FormField 라벨과 같은 보통 굵기, 묶음 제목(선택 카드·구역)은 굵게
export function StrategyFieldLabel({
  children,
  hint,
  htmlFor,
  id,
}: {
  children: React.ReactNode
  hint?: React.ReactNode
  htmlFor?: string
  /** 묶음 제목을 role=group의 aria-labelledby로 이을 때 */
  id?: string
}) {
  const Text = htmlFor ? 'label' : 'span'
  return (
    <div className="flex items-center justify-between mb-2">
      <Text id={id} htmlFor={htmlFor} className={cn('text-sm text-foreground', htmlFor ? 'font-medium' : 'font-bold')}>
        {children}
      </Text>
      {hint && (
        <span className="text-sm text-muted-foreground">
          {hint}
        </span>
      )}
    </div>
  )
}
