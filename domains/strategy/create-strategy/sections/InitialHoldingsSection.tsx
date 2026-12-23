'use client'

import { useId, type ReactNode } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { AmountInput } from '@shared/ui/AmountInput'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import type { StrategyFormValues } from '../model/strategyFormSchema'

interface Props {
  loading: boolean
  // 칸 아래 설명 — 비워도 되는 칸임을 알린다
  caption?: ReactNode
  // 평단가·수량 쌍에 걸친 사유(가드·서버 거절) — 두 입력칸 아래에 한 번 표시
  error?: string
  // 두 값이 서로를 검증하는 스키마(DCA) — 입력마다 두 칸을 함께 다시 검증해 제출 전에도 바로 보인다.
  // 없으면 이미 뜬 칸 오류만 다시 검사한다(제출 전에 새로 띄우지 않는다)
  validateOnChange?: boolean
}

const PAIR = ['initialAvgPrice', 'initialHoldings'] as const

// 중간부터 시작 — 이미 종목을 보유 중인 사용자가 기존 평단가·수량을 입력해 그 지점부터 전략을 시작하는 공통 입력(등록 전용)
// 칸 이름은 요청 바디 이름이라 제출 400의 fieldErrors가 이 칸에 붙는다
export function InitialHoldingsSection({ loading, caption = '이미 보유한 종목이 있을 때만 입력하세요.', error, validateOnChange = false }: Props) {
  const id = useId()
  const { control, trigger, getFieldState } = useFormContext<StrategyFormValues>()
  const avgPrice = useController({ control, name: 'initialAvgPrice' })
  const quantity = useController({ control, name: 'initialHoldings' })
  const pairErrorId = error ? `${id}-error` : undefined
  const avgPriceError = avgPrice.fieldState.error?.message
  const quantityError = quantity.fieldState.error?.message
  const captionId = `${id}-caption`
  const describe = (errorId: string | undefined) => ({ describedBy: [errorId, captionId].filter(Boolean).join(' '), invalid: errorId ? true : undefined })

  const onChange = (field: { onChange: (v: number | null) => void }, value: number | null) => {
    field.onChange(value)
    // 두 값은 서로를 검증한다 — 한쪽만 다시 검증하면 반대쪽 오류가 남는다
    if (validateOnChange || PAIR.some((name) => getFieldState(name).error)) void trigger([...PAIR])
  }

  return (
    <div className="py-[18px] border-b border-border">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <StrategyFieldLabel htmlFor={`${id}-avgPrice`}>평단가</StrategyFieldLabel>
          <AmountInput
            id={`${id}-avgPrice`}
            ref={avgPrice.field.ref}
            value={avgPrice.field.value ?? null}
            onChange={(value) => onChange(avgPrice.field, value)}
            onBlur={avgPrice.field.onBlur}
            unit="USD"
            disabled={loading}
            currency="USD"
            {...describe(avgPriceError ? `${id}-avgPrice-error` : pairErrorId)}
          />
          {avgPriceError && <p id={`${id}-avgPrice-error`} role="alert" className="mt-1 text-sm text-status-error">{avgPriceError}</p>}
        </div>
        <div>
          <StrategyFieldLabel htmlFor={`${id}-quantity`}>수량</StrategyFieldLabel>
          <AmountInput
            id={`${id}-quantity`}
            ref={quantity.field.ref}
            value={quantity.field.value ?? null}
            onChange={(value) => onChange(quantity.field, value)}
            onBlur={quantity.field.onBlur}
            unit="주"
            disabled={loading}
            {...describe(quantityError ? `${id}-quantity-error` : pairErrorId)}
          />
          {quantityError && <p id={`${id}-quantity-error`} role="alert" className="mt-1 text-sm text-status-error">{quantityError}</p>}
        </div>
      </div>
      {error && <p id={pairErrorId} role="alert" className="mt-1 text-sm text-status-error">{error}</p>}
      <p id={captionId} className="mt-2 text-sm text-muted-foreground">{caption}</p>
    </div>
  )
}
