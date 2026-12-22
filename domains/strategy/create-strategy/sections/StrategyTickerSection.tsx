'use client'

import { SelectionCard } from '@shared/ui/selection-card/SelectionCard'
import { StrategyFieldLabel } from '@domains/strategy/ui/StrategyFieldLabel'
import { fmtUsd } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import type { Strategy } from '@domains/strategy/model/types'
import type { PriceMap } from '@domains/account/hooks/useAccountQueries'

interface Props {
  initial?: Strategy
  ticker: string
  availableTickers: string[]
  prices: PriceMap | null
  basePrice: number | null
  loading: boolean
  onTickerChange: (code: string) => void
  customizable: boolean
  // 종목 거절(이미 쓰는 종목 등) — 원인인 칩 바로 아래에 보인다
  error?: string
}

export function StrategyTickerSection({
  initial, ticker, availableTickers, prices, basePrice, loading, onTickerChange, customizable, error,
}: Props) {
  // 고를 수 없는 경우(수정·허용 종목 1개·관리자 고정)는 읽기전용 카드 — 고정이면 선택값(설정 기본값)
  const fixedCode = initial?.ticker
    ?? (availableTickers.length === 1 ? availableTickers[0] : !customizable && availableTickers.length > 1 ? ticker : null)
  const fixedPrice = initial ? basePrice : fixedCode ? prices?.[fixedCode] ?? null : null
  // 5개부터는 한 줄에 가격이 들어가지 않아 4열로 줄을 바꾼다
  const wraps = availableTickers.length > 4
  // 4개부터는 360px 화면에서 카드 폭이 약 76px라 좌우 여백을 줄여야 "$123.45"가 들어간다
  const dense = availableTickers.length >= 4

  return (
    <div className="py-[18px] border-b border-border">
      <StrategyFieldLabel>종목</StrategyFieldLabel>
      {!initial && customizable && availableTickers.length > 1 ? (
        <div className={cn('gap-2 py-0.5', wraps ? 'grid grid-cols-4' : 'flex')}>
          {availableTickers.map((code) => {
            const sel = ticker === code
            const price = prices?.[code]
            return (
              <SelectionCard
                key={code}
                selected={sel}
                onClick={() => onTickerChange(code)}
                disabled={loading}
                className={cn('min-w-0 flex-1 py-2 text-center', dense ? 'px-1' : 'px-3')}
              >
                <div className="text-sm font-extrabold">
                  {code}
                </div>
                {price !== undefined && (
                  // 네 자리 가격은 좁은 카드에서 숫자 중간에서라도 줄을 바꿔 카드 밖으로 나가지 않게 한다
                  <div className="text-sm text-muted-foreground mt-0.5 tabular-nums [overflow-wrap:anywhere]">
                    ${fmtUsd(price)}
                  </div>
                )}
              </SelectionCard>
            )
          })}
        </div>
      ) : fixedCode ? (
        <div className="flex items-center justify-between px-[14px] py-3 rounded-sm border border-border bg-muted">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-extrabold">{fixedCode}</span>
          </div>
          {fixedPrice !== null && (
            <span className="text-sm text-muted-foreground tabular-nums">
              ${fmtUsd(fixedPrice)}
            </span>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          선택 가능한 종목이 없습니다.
        </p>
      )}
      {error && <p data-submit-reason tabIndex={-1} role="alert" className="mt-2 text-sm text-status-error">{error}</p>}
    </div>
  )
}
