'use client'

import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { KpiCard, KPI_TILE_VALUE_CLASS } from '@shared/ui/kpi-card/KpiCard'
import { isMockBroker } from '@shared/lib/api-schema'
import { RevealableValue } from '@shared/ui/RevealableValue'
import { Amount } from '@shared/ui/Amount'
import { Button } from '@/components/ui/button'
import { $api } from '@shared/api/client'
import { cn } from '@shared/lib/utils'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { ApiKeyExpiryBadge } from '@domains/account/ui/ApiKeyExpiryBadge'
import type { Account } from '@domains/account/model/types'

// 금액 타일 글씨 크기 — 공용 KPI 타일 크기에서 모바일만 text-base로 낮춰 2열 타일 폭(360px에서 약 100px)에 금액이 들어가게 한다(더 길면 공용 클래스가 줄바꿈한다)
const TILE_VALUE = cn(KPI_TILE_VALUE_CLASS, 'text-base')

// 증권사 예수금은 통화별로 따로 보인다 — 원화를 달러로 환산해 섞으면 환율에 따라 달러 숫자가 흔들려 전략 기준(달러)과 비교하기 어렵다.
// 원화 줄은 원화가 있을 때만 둔다(0이거나 api가 아직 depositKrw를 내리지 않으면 숨김)
const BROKER_DEPOSIT_HINT = '큰 숫자는 달러 예수금이고, 아래 줄은 원화 예수금을 달러로 바꾸지 않고 원화 그대로 보인 값입니다. 토스증권은 매수가능금액 기준입니다.'

interface Props {
  account: Account
}

export function AccountSummaryCard({ account }: Props) {
  const { labelOf } = useMeta()
  const isMock = isMockBroker(account.broker)
  const accountPath = { params: { path: { accountId: account.id } } }
  const ledgerQuery = $api.useQuery('get', '/api/accounts/{accountId}/ledger-totals', accountPath)
  // MOCK은 증권사 잔고 조회 대상이 아니다 — 서버 prefetch(page.tsx)와 같은 조건이다
  const portfolioQuery = $api.useQuery('get', '/api/accounts/{accountId}/portfolio', accountPath, { enabled: !isMock })
  // 조회 중·실패(undefined)와 서버가 null로 준 값은 0이 아니라 "-"로 보인다(Amount) — 잔고가 빈 것처럼 읽히지 않게 한다
  const ledger = ledgerQuery.data
  const broker = portfolioQuery.data?.summary
  // 통화는 서버 필드 우선, 없으면(로딩·실패) USD
  const ledgerCurrency = ledger?.currency ?? 'USD'

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <SectionTitle className="flex items-center gap-2">
          계좌 요약
          <ApiKeyExpiryBadge expiry={account.apiKeyExpiry} />
        </SectionTitle>
        {/* 증권사·계좌번호는 식별 정보라 머리 보조 줄에 두고, 큰 타일은 금액에만 쓴다 */}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span>{labelOf('brokers', account.broker)}</span>
          {account.accountNoMasked != null && (
            <>
              <span aria-hidden="true">·</span>
              <RevealableValue
                value={account.accountNo ?? account.accountNoMasked}
                hiddenDisplay={account.accountNoMasked}
                label="계좌번호"
                className="whitespace-nowrap tabular-nums"
              />
            </>
          )}
        </p>
      </div>
      <div className="px-4">
        <div className="grid grid-cols-2 gap-3 [&>div]:p-3 sm:[&>div]:p-5">
          <p className="col-span-2 text-xs font-medium text-muted-foreground">전략 기준</p>
          <KpiCard label="예수금" value={<Amount value={ledger?.deposit} currency={ledgerCurrency} />} valueClassName={TILE_VALUE} />
          <KpiCard label="평가금" value={<Amount value={ledger?.evaluation} currency={ledgerCurrency} />} valueClassName={TILE_VALUE} />
          {ledgerQuery.isError && !ledger && <TotalsError message="전략 기준 금액을 불러오지 못했습니다." onRetry={ledgerQuery.refetch} />}
          {!isMock && (
            <>
              <p className="col-span-2 mt-1 text-xs font-medium text-muted-foreground">증권사 기준</p>
              <KpiCard
                label="예수금"
                value={<Amount value={broker?.deposit} currency="USD" />}
                sub={broker?.depositKrw ? <Amount value={broker.depositKrw} currency="KRW" /> : undefined}
                hint={BROKER_DEPOSIT_HINT}
                valueClassName={TILE_VALUE}
              />
              <KpiCard label="평가금" value={<Amount value={broker?.posEvalUsd} currency="USD" />} valueClassName={TILE_VALUE} />
              {portfolioQuery.isError && !portfolioQuery.data && <TotalsError message="증권사 잔고를 불러오지 못했습니다." onRetry={portfolioQuery.refetch} />}
            </>
          )}
        </div>
      </div>
    </Surface>
  )
}

function TotalsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <p role="status" className="col-span-2 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
      {message}
      <Button type="button" variant="link" size="xs" className="h-auto px-0" onClick={() => onRetry()}>
        다시 시도
      </Button>
    </p>
  )
}
