'use client'

import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { Switch } from '@/components/ui/switch'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'

interface Props {
  autoStart: boolean
  setAutoStart: (v: boolean) => void
  seedMode: 'KEEP' | 'MAX'
  setSeedMode: (m: 'KEEP' | 'MAX') => void
  loading: boolean
}

const SEED_MODES = [
  { code: 'KEEP', seedType: 'MAINTAIN', sub: '수익은 빼고, 손실 땐 남은 금액으로' },
  { code: 'MAX', seedType: 'MAX', sub: '수익·손실 포함 전액 재투자' },
] as const

export function CycleSeedSection({ autoStart, setAutoStart, seedMode, setSeedMode, loading }: Props) {
  const { labelOf } = useMeta()
  return (
    <div className="pt-[18px]">
      <StrategyFieldLabel hint="">사이클 연속여부</StrategyFieldLabel>

      {/* 자동 시작 토글 */}
      <div className="flex items-center justify-between px-[14px] py-3 rounded-sm border border-border bg-card mb-[14px]">
        <div>
          <div className="text-sm font-bold text-foreground">
            다음 사이클 자동 시작
          </div>
          <div className="text-sm text-muted-foreground mt-0.5">
            사이클 종료 후 새 사이클을 자동 개시합니다.
          </div>
        </div>
        <Switch
          checked={autoStart}
          onCheckedChange={setAutoStart}
          disabled={loading}
          aria-label="다음 사이클 자동 시작"
        />
      </div>

      {/* 투자금 모드 세그먼트 */}
      {autoStart && (
        <>
          <div className="text-sm font-bold text-muted-foreground mb-1.5 tracking-[0.04em]">
            투자금 모드
          </div>
          <div className="flex gap-1 p-[3px] bg-muted rounded-[10px]">
            {SEED_MODES.map((m) => {
              const active = seedMode === m.code
              return (
                <SelectionCard
                  key={m.code}
                  selected={active}
                  disabled={loading}
                  onClick={() => setSeedMode(m.code)}
                  className="flex-1 rounded-[7px] px-3 py-2.5 text-center"
                >
                  <div className={active ? 'text-sm font-bold' : 'text-sm font-bold text-muted-foreground'}>
                    {labelOf('cycleSeedTypes', m.seedType)}
                  </div>
                  <div className="text-sm text-muted-foreground mt-0.5">
                    {m.sub}
                  </div>
                </SelectionCard>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
