'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { KpiCard, KPI_TILE_VALUE_CLASS } from '@shared/ui/kpi-card/KpiCard'
import { isMockBroker } from '@shared/lib/api-schema'
import { Badge } from '@shared/ui/Badge'
import { RevealableValue } from '@shared/ui/RevealableValue'
import { Amount } from '@shared/ui/Amount'
import { Button } from '@/components/ui/button'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { Account, AccountLedgerTotals } from '@domains/account/model/types'

// 금액 타일 글씨 크기 — 공용 KPI 타일 크기에서 모바일만 text-base로 낮춰 2열 타일 폭(360px에서 약 100px)에 금액이 들어가게 하고,
// 더 길면 타일 밖으로 넘치지 않게 줄바꿈한다
const TILE_VALUE = cn(KPI_TILE_VALUE_CLASS, 'text-base [overflow-wrap:anywhere]')

interface Props {
  account: Account
  deposit?: number | null
  posEvalUsd?: number | null
  brokerTotalsError?: boolean
  onRetryBrokerTotals?: () => void
  ledgerTotals?: AccountLedgerTotals
  ledgerTotalsError?: boolean
}

export function AccountSummaryCard({ account, deposit, posEvalUsd, brokerTotalsError, onRetryBrokerTotals, ledgerTotals, ledgerTotalsError }: Props) {
  const { labelOf } = useMeta()
  const brokerLabel = labelOf('brokers', account.broker)
  const isMock = isMockBroker(account.broker)
  const expiry = account.apiKeyExpiry?.status === 'EXPIRED' || account.apiKeyExpiry?.status === 'EXPIRING' ? account.apiKeyExpiry.status : null
  // 조회 중·실패(undefined)와 서버가 null로 준 값(조회 실패)은 모두 "-"(Amount)
  // 통화는 서버 필드 우선, 없으면(로딩·실패) USD
  const ledgerCurrency = ledgerTotals?.currency ?? 'USD'

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <SectionTitle className="flex items-center gap-2">
          계좌 요약
          {expiry && <Badge tone={expiry === 'EXPIRED' ? 'error' : 'warn'} size="sm">{labelOf('apiKeyExpiryStatuses', expiry)}</Badge>}
        </SectionTitle>
        {/* 증권사·계좌번호는 식별 정보라 머리 보조 줄에 두고, 큰 타일은 금액에만 쓴다 */}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span>{brokerLabel}</span>
          {account.accountNoMasked != null && (
            <>
              <span aria-hidden="true">·</span>
              <RevealableValue
                value={account.accountNo ?? account.accountNoMasked}
                hiddenDisplay={account.accountNoMasked}
                className="whitespace-nowrap tabular-nums"
              />
            </>
          )}
        </p>
      </div>
      <div className="px-4 pb-6 sm:px-6">
        <div className="grid grid-cols-2 gap-3 [&>div]:p-3 sm:[&>div]:p-5">
          <p className="col-span-2 text-xs font-medium text-muted-foreground">전략 기준</p>
          <KpiCard label="예수금" value={<Amount value={ledgerTotals?.deposit} currency={ledgerCurrency} />} valueClassName={TILE_VALUE} />
          <KpiCard label="평가금" value={<Amount value={ledgerTotals?.evaluation} currency={ledgerCurrency} />} valueClassName={TILE_VALUE} />
          {ledgerTotalsError && (
            <p role="status" className="col-span-2 text-xs text-muted-foreground">전략 기준 금액을 불러오지 못했습니다.</p>
          )}
          {!isMock && (
            <>
              <p className="col-span-2 mt-1 text-xs font-medium text-muted-foreground">증권사 기준</p>
              <KpiCard label="예수금" value={<Amount value={deposit} currency="USD" />} valueClassName={TILE_VALUE} />
              <KpiCard label="평가금" value={<Amount value={posEvalUsd} currency="USD" />} valueClassName={TILE_VALUE} />
              {brokerTotalsError && (
                <p role="status" className="col-span-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  증권사 잔고를 불러오지 못했습니다.
                  {onRetryBrokerTotals && (
                    <Button type="button" variant="link" size="xs" className="h-auto px-0" onClick={onRetryBrokerTotals}>
                      다시 시도
                    </Button>
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </Surface>
  )
}
