'use client'

import { useId, type Ref } from 'react'
import { Switch } from '@/components/ui/switch'
import { AmountInput } from '@shared/ui/AmountInput'
import { StrategyFieldLabel } from './StrategyFieldLabel'

interface Props {
  cycleAutoStart: boolean
  setCycleAutoStart: (v: boolean) => void
  cycleReinvestPercent: number | null
  setCycleReinvestPercent: (v: number | null) => void
  cycleReinvestPercentError?: string
  // 서버 거절 칸 포커스(useFieldRef)
  cycleReinvestPercentRef?: Ref<HTMLInputElement>
  loading: boolean
  // 자동 시작을 끄면 비율이 쓰이지 않는 화면(백테스트 — 직접 재개가 없다)은 비율 칸을 감춘다
  hidePercentWhenOff?: boolean
}

// 비율별 다음 사이클 시작 금액 설명 — 서버 CycleRestartPolicy.nextSeed와 같은 규칙. 비우면 100%로 처리된다
function reinvestPercentHint(percent: number | null): string {
  if (percent === null || percent === 100) return '수익·손실 모두 포함한 전액으로 다음 사이클을 시작합니다.'
  if (percent === 0) return '수익은 빼고 시작 금액으로, 손실이면 남은 금액으로 시작합니다.'
  return '수익은 입력한 비율만 더하고, 손실이면 남은 금액으로 시작합니다. 넣지 않은 수익은 계좌 예수금으로 남습니다.'
}

// 사이클 연속 설정 — 전략 등록·수정과 백테스트가 함께 쓴다. 구역 여백은 바깥이 정한다
export function CycleSeedSection({
  cycleAutoStart, setCycleAutoStart, cycleReinvestPercent, setCycleReinvestPercent, cycleReinvestPercentError, cycleReinvestPercentRef, loading, hidePercentWhenOff = false,
}: Props) {
  const id = useId()
  const inputId = `${id}-reinvest-percent`
  const errorId = `${id}-reinvest-percent-error`
  return (
    <div>
      <StrategyFieldLabel>사이클 연속여부</StrategyFieldLabel>

      {/* 자동 시작 토글 */}
      <div className="flex items-center justify-between gap-3 px-[14px] py-3 rounded-lg border border-border bg-card">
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
      {(cycleAutoStart || !hidePercentWhenOff) && <div className="mt-[14px]">
        <label htmlFor={inputId} className="mb-2 block text-sm font-medium text-foreground">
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
          placeholder="100"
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
      </div>}
    </div>
  )
}
