'use client'

import { Zap, Activity } from 'lucide-react'
import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { StrategyFieldLabel } from '../StrategyFieldLabel'
import type { Strategy } from '@domains/strategy/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { StrategyTypeMeta } from '@domains/meta/model/types'

interface Props {
  initial?: Strategy
  type: string
  setType: (t: string) => void
  loading: boolean
  strategyTypes: StrategyTypeMeta[]
  restrictionNotes?: string[] // 계좌 증권사 제한으로 숨긴 유형 안내
}

export function StrategyTypeSection({ initial, type, setType, loading, strategyTypes, restrictionNotes = [] }: Props) {
  const { labelOf } = useMeta()
  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel>매매 전략</StrategyFieldLabel>
      {initial ? (
        <div className="flex items-center gap-2 px-[14px] py-3 rounded-sm border border-border bg-muted">
          <span className="text-sm font-[800] text-rose-600">
            {labelOf('strategyTypes', initial.type)}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {strategyTypes.length === 0 && (
            <p className="col-span-2 rounded-sm border border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
              현재 등록 가능한 전략이 없습니다.
            </p>
          )}
          {strategyTypes.map((t) => {
            const selected = type === t.code
            const singleTicker = (t.availableTickers?.length ?? 0) <= 1
            return (
              <SelectionCard
                key={t.code}
                selected={selected}
                onClick={() => setType(t.code)}
                disabled={loading}
                className="flex items-center gap-2 rounded-lg px-[14px] py-4"
              >
                <span className={selected ? 'size-4 shrink-0 text-selection-fg' : 'size-4 shrink-0 text-muted-foreground'}>
                  {singleTicker ? <Activity size={16} /> : <Zap size={16} />}
                </span>
                <span className="text-sm font-[800]">
                  {labelOf('strategyTypes', t.code)}
                </span>
              </SelectionCard>
            )
          })}
          {restrictionNotes.map((note) => (
            <p key={note} className="col-span-2 text-xs text-muted-foreground">{note}</p>
          ))}
        </div>
      )}
    </div>
  )
}
