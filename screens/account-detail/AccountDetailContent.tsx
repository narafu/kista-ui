'use client'

import Link from 'next/link'

import { $api } from '@shared/api/client'
import { isMockBroker } from '@shared/lib/api-schema'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { buttonVariants } from '@/components/ui/button-variants'
import { cn } from '@shared/lib/utils'
import type { AccountLedgerTotals } from '@domains/account/model/types'
import { AccountDetailTabs } from './AccountDetailTabs'

interface Props {
  accountId: string
}

export function AccountDetailContent({ accountId }: Props) {
  const { data: account } = $api.useSuspenseQuery('get', '/api/accounts/{id}', { params: { path: { id: accountId } } })
  const pathAccountId = { params: { path: { accountId } } }
  // MOCK 계좌는 주식 포트폴리오 대상이 아니라 서버 prefetch와 같은 조건으로 스킵
  const { data: portfolio } = $api.useQuery('get', '/api/accounts/{accountId}/portfolio', pathAccountId, {
    enabled: !isMockBroker(account.broker),
  })
  const ledgerQuery = $api.useQuery('get', '/api/accounts/{accountId}/ledger-totals', pathAccountId)

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="계좌 목록"
        eyebrowHref="/accounts"
        title={account.nickname}
        actions={
          <Link
            href={`/accounts/${accountId}/edit`}
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
          >
            수정
          </Link>
        }
      />

      <AccountDetailTabs
        account={account}
        deposit={portfolio?.summary?.deposit ?? 0}
        posEvalUsd={portfolio?.summary?.posEvalUsd ?? 0}
        ledgerTotals={ledgerQuery.data as AccountLedgerTotals | undefined}
        ledgerTotalsError={ledgerQuery.isError && !ledgerQuery.data}
      />
    </div>
  )
}
