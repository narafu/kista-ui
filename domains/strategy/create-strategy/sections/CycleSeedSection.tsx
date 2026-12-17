'use client'

import { useId } from 'react'
import { Switch } from '@/components/ui/switch'
import { AmountInput } from '@shared/ui/AmountInput'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'

interface Props {
  autoStart: boolean
  setAutoStart: (v: boolean) => void
  reinvestRate: number | null
  setReinvestRate: (v: number | null) => void
  reinvestRateError?: string
  loading: boolean
}

// 비율별 다음 사이클 시작 금액 설명 — 서버 CycleRestartPolicy.nextSeed와 같은 규칙
function reinvestRateHint(rate: number | null): string {
  if (rate === 100) return '수익·손실 모두 포함한 전액으로 다음 사이클을 시작합니다.'
  if (rate === 0) return '수익은 빼고 시작 금액으로, 손실이면 남은 금액으로 시작합니다.'
  return '수익은 입력한 비율만 더하고, 손실이면 남은 금액으로 시작합니다. 넣지 않은 수익은 계좌 예수금으로 남습니다.'
}

export function CycleSeedSection({ autoStart, setAutoStart, reinvestRate, setReinvestRate, reinvestRateError, loading }: Props) {
  const id = useId()
  const errorId = `${id}-reinvest-rate-error`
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

      {/* 수익 재투자 비율 — 자동 시작일 때만 의미가 있다 */}
      {autoStart && (
        <div>
          <label htmlFor={`${id}-reinvest-rate`} className="block text-sm font-bold text-muted-foreground mb-1.5 tracking-[0.04em]">
            수익 재투자 비율
          </label>
          <AmountInput
            id={`${id}-reinvest-rate`}
            value={reinvestRate}
            onChange={setReinvestRate}
            unit="%"
            maxDecimals={0}
            disabled={loading}
            placeholder="100"
            errorId={reinvestRateError ? errorId : undefined}
          />
          {reinvestRateError
            ? <p id={errorId} role="alert" className="mt-1 text-sm text-status-error">{reinvestRateError}</p>
            : <p className="text-sm text-muted-foreground mt-1">{reinvestRateHint(reinvestRate)}</p>}
        </div>
      )}
    </div>
  )
}
