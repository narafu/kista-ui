'use client'

import { Badge } from '@shared/ui/Badge'
import { Button } from '@/components/ui/button'
import { StrategyFieldLabel } from '../StrategyFieldLabel'
import { SeedAmountInput } from './SeedAmountInput'
import { roundDecimal } from '@shared/lib/format'
import { Amount } from '@shared/ui/Amount'

const FILL_PERCENTS = [25, 50, 75, 100]

interface Props {
  hint?: string
  seedUsdInput: number | null
  setSeedUsdInput: (v: number | null) => void
  // 가용 예수금 — 참고값·비율 채우기용, 시드 검증에는 쓰지 않는다 (모의계좌·조회 실패는 null)
  availableCash: number | null
  minSeed: number | null
  isBelowMinSeed: boolean
  // 가용 예수금 초과 경고 문장(서버 detail) — 있으면 입력칸 아래에 보이고, 금액이 겹치므로 머리 힌트의 가용 예수금은 뺀다
  cashWarning?: string
  loading: boolean
  mockBadgeLabel?: string
}

// 채우기 금액은 달러 단위 (roundDecimal은 부동소수 오차 제거용)
function fillAmount(availableCash: number, percent: number) {
  const scaled = roundDecimal((availableCash * percent) / 100, 6)
  return percent === 100 ? Math.floor(scaled) : Math.ceil(scaled)
}

// 호출부 힌트(수정 모드 안내 등)가 있어도 가용 예수금은 함께 보여야 비율 버튼의 기준을 알 수 있다
function seedHint(hint: string | undefined, availableCash: number | null, mockBadgeLabel?: string, cashWarning?: string) {
  if (availableCash !== null && !cashWarning) {
    return <>{hint && `${hint} · `}가용 예수금 <Amount value={availableCash} currency="USD" /></>
  }
  if (hint) return hint
  if (mockBadgeLabel) return <Badge tone="brand" size="md">{mockBadgeLabel}</Badge>
  return undefined
}

export function SeedInputSection({
  hint,
  seedUsdInput, setSeedUsdInput,
  availableCash, minSeed, isBelowMinSeed, cashWarning, loading,
  mockBadgeLabel,
}: Props) {
  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel
        hint={seedHint(hint, availableCash, mockBadgeLabel, cashWarning)}
      >
        예수금
      </StrategyFieldLabel>

      <SeedAmountInput
        value={seedUsdInput}
        onChange={setSeedUsdInput}
        deposit={availableCash}
        minSeed={minSeed}
        belowMinSeed={isBelowMinSeed}
        cashWarning={cashWarning}
        disabled={loading}
      />

      {availableCash !== null && availableCash > 0 && (
        <div className="flex gap-2 mt-3">
          {FILL_PERCENTS.map((p) => (
            <Button
              key={p}
              type="button"
              variant="outline"
              size="sm"
              disabled={loading}
              // 100%는 내림(예수금 초과 방지), 그 외는 올림(시드 부족 방지)
              onClick={() => setSeedUsdInput(fillAmount(availableCash, p))}
            >
              {p}%
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
