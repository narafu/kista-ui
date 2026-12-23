'use client'

import { ReadOnlyBox } from '@domains/strategy/ui/ReadOnlyBox'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import { StrategyTypeCards } from '@domains/strategy/ui/StrategyTypeCards'
import type { Strategy } from '@domains/strategy/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { StrategyTypeMeta } from '@domains/meta/model/types'

interface Props {
  initial?: Strategy
  type: string
  setType: (t: string) => void
  loading: boolean
  strategyTypes: StrategyTypeMeta[]
}

export function StrategyTypeSection({ initial, type, setType, loading, strategyTypes }: Props) {
  const { labelOf } = useMeta()
  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel>매매 전략</StrategyFieldLabel>
      {initial ? (
        <ReadOnlyBox className="text-sm font-extrabold text-rose-600">{labelOf('strategyTypes', initial.type)}</ReadOnlyBox>
      ) : strategyTypes.length === 0 ? (
        <p className="rounded-lg border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
          현재 등록 가능한 전략이 없습니다.
        </p>
      ) : (
        <StrategyTypeCards types={strategyTypes} value={type} onSelect={setType} disabled={loading} />
      )}
    </div>
  )
}
