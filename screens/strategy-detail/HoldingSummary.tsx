'use client'

import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccountPricesQuery } from '@domains/account/hooks/useAccountQueries'
import { fmtMoneyOrDash } from '@shared/lib/format/money'
import { fmtShares, fmtSignedPercent } from '@shared/lib/format/number'
import { pnlRatioTextClass } from '@shared/lib/format/pnl'
import { cn } from '@shared/lib/utils'
import { Amount } from '@shared/ui/Amount'

interface Props {
  accountId: string
  ticker: string
  holdings: number | null | undefined
  avgPrice: number | null | undefined
  /** 라벨 줄 오른쪽 끝의 상태 배지 — 금액 줄에 두면 좁은 폭에서 수익률이 밀린다 */
  badges?: ReactNode
}

// 보유 수량·평단가는 원장이 SSOT, 현재가만 시장별 시세로 받는다(실잔고는 보지 않는다).
export function HoldingSummary({ accountId, ticker, holdings, avgPrice, badges }: Props) {
  const prices = useAccountPricesQuery(accountId, [ticker])
  const price = prices.data?.[ticker]
  // 보유가 없으면 평가할 대상이 없어 -, 있는데 현재가가 없으면 확인 불가, 조회 중이면 스켈레톤
  const held = holdings != null && holdings > 0
  const settled = !!prices.data || prices.isError
  const returnRatio = price != null && avgPrice != null && avgPrice > 0 ? price / avgPrice - 1 : null

  return (
    <div>
      <div className="flex min-h-5 items-start justify-between gap-2">
        <p className="shrink-0 text-sm font-medium text-muted-foreground">평가금액</p>
        {badges}
      </div>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
        {held && price == null ? (
          settled
            ? <span className="text-lg leading-9 text-muted-foreground xl:leading-10">확인 불가</span>
            : <Skeleton className="h-9 w-40 xl:h-10" />
        ) : (
          <>
            <span className="text-3xl font-bold leading-tight text-foreground tabular-nums [overflow-wrap:anywhere] xl:text-4xl">
              <Amount value={holdings != null && price != null ? holdings * price : null} currency="USD" />
            </span>
            {held && returnRatio != null && (
              <span className={cn('text-xl font-bold tabular-nums', pnlRatioTextClass(returnRatio))}>
                <span className="sr-only">수익률 </span>{fmtSignedPercent(returnRatio)}
              </span>
            )}
          </>
        )}
      </div>
      <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
        보유 {holdings != null ? fmtShares(holdings) : '-'} · 평단가 {fmtMoneyOrDash(avgPrice ?? null, 'USD')}
      </p>
      {/* 평가할 보유가 있고 가격 데이터 자체가 없을 때만 — 재조회 실패여도 이전 데이터가 남아 있으면 안내하지 않는다 */}
      {held && prices.isError && !prices.data && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          현재가를 불러오지 못했습니다.
          <Button variant="outline" size="sm" onClick={() => void prices.refetch()}>다시 시도</Button>
        </p>
      )}
    </div>
  )
}
