import { Check } from 'lucide-react'
import { cn } from '@shared/lib/utils'

interface TimelineStep {
  label: string
  description?: string
  done?: boolean
}

interface TimelineProps {
  steps: TimelineStep[]
}

export function Timeline({ steps }: TimelineProps) {
  // 아직 끝나지 않은 첫 단계를 "지금 단계"로 강조한다 — 완료와 대기만 있으면 어디쯤인지 눈으로 세야 한다
  const currentIndex = steps.findIndex((step) => !step.done)
  return (
    <ol className="flex flex-col">
      {steps.map((step, i) => {
        const current = i === currentIndex
        return (
          <li key={step.label} aria-current={current ? 'step' : undefined} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  'size-7 rounded-full border-2 flex items-center justify-center shrink-0',
                  step.done
                    ? 'bg-status-ok border-status-ok text-white dark:text-background'
                    : current
                      ? 'bg-background border-brand-fg text-brand-fg'
                      : 'bg-background border-border text-muted-foreground',
                )}
              >
                {step.done ? (
                  <Check className="size-3.5" />
                ) : (
                  <span className="text-xs font-semibold">{i + 1}</span>
                )}
              </div>
              {i < steps.length - 1 && (
                <div className={cn('w-px flex-1 my-1', step.done ? 'bg-status-ok/30' : 'bg-border')} />
              )}
            </div>
            <div className="pb-6">
              <p
                className={cn(
                  'text-sm font-semibold',
                  step.done || current ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {step.label}
              </p>
              {step.description && (
                <p className="text-sm text-muted-foreground mt-0.5">{step.description}</p>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
