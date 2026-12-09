'use client'

import { useId } from 'react'
import { cn } from '@shared/lib/utils'
import { fmtMoney } from '@shared/lib/format'
import { CURRENCY_SCALE } from '@shared/lib/api-schema'
import { useDecimalAmountText } from '@shared/lib/hooks/use-decimal-amount-text'
import { selectAllOnFocus } from '@shared/ui/select-all-on-focus'

interface Props {
  value: number | null
  onChange: (v: number | null) => void
  deposit: number | null
  minSeed: number | null
  // 최소 투자금 판정은 보유 평가금액까지 합산하는 폼 검증(useStrategyForm isBelowMinSeed)을 그대로 따른다
  belowMinSeed: boolean
  // 서버 검증 경고(AVAILABLE_CASH_EXCEEDED) 문장 — 원인 칸 바로 아래에 서버 detail 그대로 보인다
  cashWarning?: string
  disabled?: boolean
}

type StatusProps = Omit<Props, 'onChange' | 'disabled'> & { id: string }

// 입력칸 아래 안내 줄 — 박스로 감싸면 두 번째 입력칸처럼 보여 문장 한 줄로 둔다.
// 미달·초과는 함께 뜰 수 있고, 둘 다 없을 때만 즉시 시작 가능 → 최소 투자금 안내 순으로 하나를 보인다
function SeedStatusLines({ value, deposit, minSeed, belowMinSeed, cashWarning }: Omit<StatusProps, 'id'>) {
  const amount = value !== null && value > 0 ? value : null
  const sufficient = deposit !== null && amount !== null && deposit >= amount
  const below = belowMinSeed && minSeed !== null
  const minText = minSeed !== null && `최소 ${fmtMoney(minSeed, 'USD')} (보유 평가금액 포함)`

  if (below || cashWarning) {
    return (
      <>
        {below && (
          <p className="mt-2 text-sm text-warn tabular-nums">
            <span className="font-bold">최소 투자금 미달</span> {minText}
          </p>
        )}
        {cashWarning && <p className="mt-1 first:mt-2 text-sm text-warn">{cashWarning}</p>}
      </>
    )
  }
  if (sufficient) return <p className="mt-2 text-sm font-semibold text-brand-fg-soft">예수금으로 즉시 시작 가능</p>
  // 최소 투자금이 없으면(VR·DCA) 알릴 내용이 없다
  if (!minText) return null
  return <p className="mt-2 text-sm text-muted-foreground tabular-nums">{minText}</p>
}

// 래퍼는 항상 둬서 입력칸의 aria-describedby가 빈 상태에서도 있는 id를 가리킨다
function SeedStatus({ id, ...rest }: StatusProps) {
  return <div id={id} className="break-keep"><SeedStatusLines {...rest} /></div>
}

export function SeedAmountInput({ value, onChange, deposit, minSeed, belowMinSeed, cashWarning, disabled }: Props) {
  const { text, handleChange } = useDecimalAmountText({ value, onChange, maxDecimals: CURRENCY_SCALE.USD })
  const statusId = useId()

  return (
    <div className="min-w-0">
      <div
        className={cn(
          'min-w-0 rounded-lg border bg-card flex items-center px-3.5 h-11',
          // 상시 rose 테두리는 강조라 포커스와 구분되지 않는다 — 포커스는 공용 Input과 같은 ring을 덧씌운다
          disabled ? 'opacity-50' : 'border-rose-400 shadow-[0_0_0_3px_rgba(203,131,106,0.18)] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
        )}
      >
        <span className="text-sm font-extrabold text-rose-600 mr-1.5">$</span>
        {/* 단위·기호를 품은 컨테이너가 테두리·포커스를 그리므로 안쪽은 공용 Input이 아닌 투명 raw input */}
        <input
          type="text"
          inputMode="decimal"
          aria-label="예수금 (USD)"
          aria-describedby={statusId}
          value={text}
          disabled={disabled}
          placeholder="0"
          maxLength={18}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={selectAllOnFocus}
          className="flex-1 border-0 outline-none bg-transparent font-extrabold text-foreground text-right min-w-0 text-lg"
        />
        <span className="text-xs font-semibold text-muted-foreground ml-1.5">USD</span>
      </div>

      <SeedStatus id={statusId} value={value} deposit={deposit} minSeed={minSeed} belowMinSeed={belowMinSeed} cashWarning={cashWarning} />
    </div>
  )
}
