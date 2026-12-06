'use client'

import { Button } from '@/components/ui/button'
import { KpiCard } from '@shared/ui/kpi-card/KpiCard'
import { useAccountPricesQuery } from '@domains/account/hooks/useAccountQueries'
import { cn } from '@shared/lib/utils'
import { Amount } from '@shared/ui/Amount'
import { fmtMoneyOrDash, fmtShares, fmtSignedPercent, pnlTextClass } from '@shared/lib/format'

// 주식 전략 상세의 전략타입·금액 타일(StrategyMetaSection TILE_VALUE)과 같은 크기·모바일 2열 — 긴 전략타입 이름은 2열 칸에서 두 줄로 접힐 수 있다
export const TILE = { className: 'p-4 lg:p-5', valueClassName: 'text-lg sm:text-xl lg:text-2xl tabular-nums break-keep' }
const UNAVAILABLE = <span className="text-base font-normal text-muted-foreground">확인 불가</span>

interface Props {
  accountId: string
  ticker: string
  holdings: number | null | undefined
  avgPrice: number | null | undefined
  /** 반쪽 폭 열에 놓일 때 열 수를 줄이는 등 그리드 클래스 보강 */
  gridClassName?: string
}

// 보유 수량·평단가는 원장이 SSOT, 현재가만 시장별 시세로 받는다(실잔고는 보지 않는다).
export function HoldingGrid({ accountId, ticker, holdings: holdingsProp, avgPrice, gridClassName }: Props) {
  const holdings = holdingsProp ?? null
  const avg = avgPrice ?? null
  const prices = useAccountPricesQuery(accountId, [ticker])
  const price = prices.data?.[ticker]
  const settled = !!prices.data || prices.isError
  const priced = price != null
  const evalAmount = holdings != null && priced ? holdings * price : null
  const returnRatio = priced && avg != null && avg > 0 ? price / avg - 1 : null
  // 보유가 없으면 평가할 대상이 없어 -, 있는데 현재가가 없으면 확인 불가, 조회 중이면 스켈레톤
  const held = holdings != null && holdings > 0
  const loading = held && !priced && !settled
  const unavailable = held && !priced && settled
  return (
    <div className="space-y-2">
      <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', gridClassName)}>
        <KpiCard label="보유 수량" value={holdings != null ? fmtShares(holdings) : '-'} {...TILE} />
        <KpiCard label="평단가" value={fmtMoneyOrDash(avg, 'USD')} {...TILE} />
        <KpiCard label="평가금액" value={unavailable ? UNAVAILABLE : <Amount value={evalAmount} currency="USD" />} skeleton={loading} {...TILE} />
        <KpiCard
          label="수익률"
          value={unavailable ? UNAVAILABLE : returnRatio != null ? <span className={pnlTextClass(returnRatio)}>{fmtSignedPercent(returnRatio)}</span> : '-'}
          skeleton={loading}
          {...TILE}
        />
      </div>
      {/* 평가할 보유가 있고 가격 데이터 자체가 없을 때만 — 재조회 실패여도 이전 데이터가 남아 있으면 안내하지 않는다 */}
      {held && prices.isError && !prices.data && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          현재가를 불러오지 못했습니다.
          <Button variant="outline" size="sm" onClick={() => void prices.refetch()}>다시 시도</Button>
        </p>
      )}
    </div>
  )
}
