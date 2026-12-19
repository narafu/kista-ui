'use client'

import { type ReactNode, useState } from 'react'
import { useController, type Control } from 'react-hook-form'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@shared/lib/utils'
import { type StrategyType } from '@shared/lib/api-schema'
import type { RuntimeConfig } from '../model/runtimeSettings'
import { ToggleRow } from './ToggleRow'

// 운영 설정의 전략 한 줄 — 켜기 토글과 그 전략의 생성 설정 패널

// 전략 토글 아래에 그 전략의 생성 설정을 붙인다. 꺼진 전략은 요약 한 줄로 접되, 켜기 전에 미리 맞출 수 있게 펼칠 수 있다.
// 저장 시도 후 오류가 있으면 접힌 상태라도 펼친다 — 보이지 않는 오류로 저장만 막히지 않게
export function StrategyBlock({ control, strategy, label, summary, hasError, children }: {
  control: Control<RuntimeConfig>
  strategy: StrategyType
  label: string
  summary: string
  hasError: boolean
  children: ReactNode
}) {
  const { field } = useController({ control, name: `strategies.${strategy}.enabled` })
  const enabled = field.value
  const [open, setOpen] = useState(false)
  const expanded = enabled || open || hasError
  const panelId = `strategy-${strategy}-fields`

  return (
    <div>
      {/* 토글할 때마다 수동 펼침을 되돌린다 — 다시 끄면 접힌 상태로 돌아가게 */}
      <ToggleRow id={`strategy-${strategy}`} label={label} checked={enabled} onChange={(next) => { setOpen(false); field.onChange(next) }} />
      {!enabled && (
        <div className="-mt-1 flex items-center justify-between gap-3 pb-3">
          <p className="min-w-0 truncate text-xs text-muted-foreground">{summary}</p>
          {!hasError && (
            <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} onClick={() => setOpen((v) => !v)}>
              {expanded ? '설정 접기' : '설정 펼치기'} <ChevronDown className={cn('transition-transform', expanded && 'rotate-180')} />
            </Button>
          )}
        </div>
      )}
      {expanded && (
        <div id={panelId} className="mb-3 rounded-md border border-border bg-muted/30 px-3 sm:px-4">
          {children}
        </div>
      )}
    </div>
  )
}
