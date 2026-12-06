'use client'

import { CheckCircle2, Circle } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@shared/lib/utils'
import { fmtYearMonthKo } from '@shared/lib/format'
import { $api } from '@shared/api/client'

interface Props {
  month: string
  completed: boolean
}

export function ToggleMonthlyCheckButton({ month, completed }: Props) {
  const mutation = $api.useMutation('patch', '/api/finance/monthly-closings/{month}')

  function handleClick() {
    mutation.mutate(
      { params: { path: { month } }, body: { completed: !completed } },
      {
        onSuccess: () => {
          const label = fmtYearMonthKo(month)
          toast.success(completed ? `${label} 기록 점검 완료를 해제했습니다` : `${label} 기록 점검을 완료로 표시했습니다`)
        },
      },
    )
  }

  // 완료/미완료 상태를 status 토큰·점선 pill로 보여주는 상태 토글 — buttonVariants에 해당 형태가 없어 raw button
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={mutation.isPending}
      aria-pressed={completed}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors disabled:opacity-50',
        completed
          ? 'border-status-ok bg-status-ok-bg text-status-ok'
          : 'border-dashed border-muted-foreground/50 bg-transparent text-muted-foreground hover:border-foreground/60 hover:text-foreground',
      )}
    >
      {completed ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />}
      {mutation.isPending ? '저장 중…' : completed ? '기록 점검 완료됨' : '기록 점검 완료로 표시'}
    </button>
  )
}
