import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'

import { PageHeader } from '@widgets/page-header'
import { AccountsPageContent } from '@widgets/accounts-grid/AccountsPageContent'
import { getAuthToken } from '@shared/lib/auth/token'
import { accountKeys, accountListQueryOptions } from '@entities/account'
import { strategyListByAccountQueryOptions } from '@entities/strategy'
import { NewAccountButton } from '@features/account/create-account'
import { AddStrategyButton } from '@features/strategy/create-strategy'
import type { Account } from '@entities/account'
import { HydrationBoundary, createQueryClient } from '@shared/lib/query'

export const metadata: Metadata = {
  title: '계좌 목록',
  description: '연결된 증권사 계좌 목록',
}

export default async function AccountsPage() {
  const token = await getAuthToken()
  const queryClient = createQueryClient()

  if (token) {
    await queryClient.prefetchQuery(accountListQueryOptions(token))
    const accounts = queryClient.getQueryData<Account[]>(accountKeys.list()) ?? []
    await Promise.all(
      accounts.map((account) =>
        queryClient
          .prefetchQuery(strategyListByAccountQueryOptions(account.id, token))
          .catch(() => undefined),
      ),
    )
  }

  return (
    <div>
      {/* 헤더의 전략 추가가 계좌 목록 캐시를 읽으므로 헤더도 HydrationBoundary 안에 둔다 */}
      <HydrationBoundary state={dehydrate(queryClient)}>
        <PageHeader
          eyebrow="계좌"
          title="계좌 목록"
          actions={
            <>
              <AddStrategyButton />
              <NewAccountButton>계좌 등록</NewAccountButton>
            </>
          }
        />
        <AccountsPageContent />
      </HydrationBoundary>
    </div>
  )
}
