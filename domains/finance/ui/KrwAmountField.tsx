'use client'

import type { ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { InputWithUnit } from '@shared/ui/InputUnitSuffix'
import { selectAllOnFocus } from '@shared/ui/select-all-on-focus'
import { digitsOnly, formatAmountDisplay } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'

// 2^53(Number.MAX_SAFE_INTEGER, 16자리)을 넘으면 Number 변환에서 값이 틀어진다 — 15자리(999조)까지만 받는다
export const KRW_AMOUNT_MAX_DIGITS = 15

// 붙여넣기·입력에서 숫자만 남기고 앞자리 0을 하나로 줄이며 자릿수를 자른다. '' = 빈 값, '0' = 0원(서로 다르다)
export function normalizeAmountDigits(raw: string): string {
  return digitsOnly(raw).replace(/^0+(?=\d)/, '').slice(0, KRW_AMOUNT_MAX_DIGITS)
}

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  // 숫자 문자열(콤마 없음). '' = 비어 있음
  value: string
  onValueChange: (digits: string) => void
  // 단위("원") 요소 id — 입력의 aria-describedby에 붙는다
  unitId: string
  wrapperClassName?: string
}

// 가계부 원화 금액 칸 — 천 단위 콤마 표시, 숫자만, 15자리 제한, 빈 값과 0 구분. 거래·자산·예산·일괄 등록이 함께 쓴다.
// shared AmountInput(자체 상자·콤마 없음)과 달리 공용 Input 모양을 유지한다. FormField children에서는 f를 그대로 펼쳐 넘긴다
export function KrwAmountField({ value, onValueChange, unitId, wrapperClassName, className, onFocus, 'aria-describedby': describedBy, ...inputProps }: Props) {
  return (
    <InputWithUnit unit="원" unitId={unitId} className={wrapperClassName}>
      <Input
        {...inputProps}
        aria-describedby={[describedBy, unitId].filter(Boolean).join(' ')}
        inputMode="numeric"
        value={formatAmountDisplay(value)}
        onChange={(e) => onValueChange(normalizeAmountDigits(e.target.value))}
        onFocus={onFocus ?? selectAllOnFocus}
        className={cn('h-11 pr-8 text-right tabular-nums', className)}
      />
    </InputWithUnit>
  )
}
