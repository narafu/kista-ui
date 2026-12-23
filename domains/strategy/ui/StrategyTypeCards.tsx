'use client'

import { Zap, Activity } from 'lucide-react'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { StrategyTypeMeta } from '@domains/meta/model/types'

interface Props {
  types: StrategyTypeMeta[]
  value: string
  onSelect: (code: string) => void
  disabled: boolean
}

// 매매 전략 선택 카드 — 전략 등록과 백테스트가 함께 쓴다
export function StrategyTypeCards({ types, value, onSelect, disabled }: Props) {
  const { labelOf } = useMeta()
  return (
    <div role="group" aria-label="매매 전략" className="grid grid-cols-2 gap-2.5">
      {types.map((t) => {
        const selected = value === t.code
        const Icon = (t.availableTickers?.length ?? 0) <= 1 ? Activity : Zap
        return (
          <SelectionCard
            key={t.code}
            selected={selected}
            onClick={() => onSelect(t.code)}
            disabled={disabled}
            className="flex items-center gap-2 rounded-lg px-[14px] py-4"
          >
            <Icon className={selected ? 'size-4 shrink-0 text-selection-fg' : 'size-4 shrink-0 text-muted-foreground'} />
            <span className="text-sm font-extrabold">{labelOf('strategyTypes', t.code)}</span>
          </SelectionCard>
        )
      })}
    </div>
  )
}
