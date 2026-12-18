'use client'

import { useId, type Ref } from 'react'
import { Switch } from '@/components/ui/switch'
import { AmountInput } from '@shared/ui/AmountInput'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'

interface Props {
  cycleAutoStart: boolean
  setCycleAutoStart: (v: boolean) => void
  cycleReinvestPercent: number | null
  setCycleReinvestPercent: (v: number | null) => void
  cycleReinvestPercentError?: string
  // 서버 거절 칸 포커스(useFieldRef)
  cycleReinvestPercentRef?: Ref<HTMLInputElement>
  loading: boolean
}

// 비율별 다음 사이클 시작 금액 설명 — 서버 CycleRestartPolicy.nextSeed와 같은 규칙
function reinvestPercentHint(percent: number | null): string {
  if (percent === 100) return '수익·손실 모두 포함한 전액으로 다음 사이클을 시작합니다.'
  if (percent === 0) return '수익은 빼고 시작 금액으로, 손실이면 남은 금액으로 시작합니다.'
  return '수익은 입력한 비율만 더하고, 손실이면 남은 금액으로 시작합니다. 넣지 않은 수익은 계좌 예수금으로 남습니다.'
}

export function CycleSeedSection({
  cycleAutoStart, setCycleAutoStart, cycleReinvestPercent, setCycleReinvestPercent, cycleReinvestPercentError, cycleReinvestPercentRef, loading,
}: Props) {
  const id = useId()
  const inputId = `${id}-reinvest-percent`
  const errorId = `${id}-reinvest-percent-error`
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
          checked={cycleAutoStart}
          onCheckedChange={setCycleAutoStart}
          disabled={loading}
          aria-label="다음 사이클 자동 시작"
        />
      </div>

      {/* 수익 재투자 비율 — 자동 시작이 꺼져도 저장되고, 전략을 직접 재개할 때 새 사이클 시작 금액에 쓰인다(서버 규칙) */}
      <div>
        <label htmlFor={inputId} className="block text-sm font-bold text-muted-foreground mb-1.5 tracking-[0.04em]">
          수익 재투자 비율
        </label>
        <AmountInput
          id={inputId}
          ref={cycleReinvestPercentRef}
          value={cycleReinvestPercent}
          onChange={setCycleReinvestPercent}
          unit="%"
          maxDecimals={0}
          disabled={loading}
          placeholder="0~100"
          errorId={cycleReinvestPercentError ? errorId : undefined}
        />
        {cycleReinvestPercentError
          ? <p id={errorId} role="alert" className="mt-1 text-sm text-status-error">{cycleReinvestPercentError}</p>
          : (
              <p className="text-sm text-muted-foreground mt-1">
                {cycleAutoStart ? '' : '자동 시작을 끄면 이 비율은 전략을 직접 재개할 때 적용됩니다. '}
                {reinvestPercentHint(cycleReinvestPercent)}
              </p>
            )}
      </div>
    </div>
  )
}
