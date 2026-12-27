'use client'

import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import { ReadOnlyBox } from '@domains/strategy/ui/ReadOnlyBox'
import type { DivisionCount } from '../model/strategyFormSchema'

interface Props {
  visible: boolean
  divisionCount: DivisionCount
  setDivisionCount: (n: DivisionCount) => void
  loading: boolean
  isEdit: boolean
  options: number[]
  customizable: boolean
}

export function DivisionCountSection({
  visible, divisionCount, setDivisionCount, loading, isEdit, options, customizable,
}: Props) {
  if (!visible) return null
  // 고를 수 없으면(수정·관리자 고정) 종목처럼 읽기 전용으로 보인다
  const readOnly = isEdit || !customizable

  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel hint="">분할 수</StrategyFieldLabel>
      {readOnly ? (
        <ReadOnlyBox className="text-sm font-extrabold">{divisionCount}분할</ReadOnlyBox>
      ) : (
        <div className="flex gap-1 p-[3px] bg-muted rounded-[10px]">
          {options.map((value) => {
            const active = divisionCount === value
            return (
              <SelectionCard
                key={value}
                selected={active}
                disabled={loading}
                onClick={() => setDivisionCount(value)}
                className="flex-1 rounded-[7px] px-3 py-2.5 text-center"
              >
                <div className={active ? 'text-sm font-bold' : 'text-sm font-bold text-muted-foreground'}>
                  {value}분할
                </div>
              </SelectionCard>
            )
          })}
        </div>
      )}
      {isEdit && <p className="text-sm text-muted-foreground mt-1.5">분할 수는 등록 후 변경할 수 없습니다.</p>}
    </div>
  )
}
