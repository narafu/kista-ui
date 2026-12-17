import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'

import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { AccountsPageContent } from '@screens/accounts/accounts-grid/AccountsPageContent'
import { getAuthToken } from '@shared/lib/auth/token'
import { NewAccountButton } from '@domains/account/create-account/NewAccountButton'
import { AddStrategyButton } from '@domains/strategy/create-strategy/AddStrategyButton'
import { createServerApi } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

export const metadata: Metadata = {
  title: '계좌 목록',
  description: '연결된 증권사 계좌 목록',
}

export default async function AccountsPage() {
  const token = await getAuthToken()
  const queryClient = createQueryClient()

  if (token) {
    const serverApi = createServerApi(token)
    // prefetch와 같게 실패는 삼키고 빈 목록으로 둔다
    const accounts = (await queryClient.fetchQuery(serverApi.queryOptions('get', '/api/accounts')).catch(() => null))?.items ?? []
    await Promise.all(
      accounts.map((account) =>
        queryClient
          .prefetchQuery(serverApi.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } }))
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
              {/* brand CTA는 화면당 하나 — 계좌가 있으면 전략 추가가 주 버튼, 없으면 빈 상태의 "계좌 등록하기"가 주 버튼이다 */}
              <NewAccountButton variant="outline">계좌 등록</NewAccountButton>
            </>
          }
        />
        <AccountsPageContent />
      </HydrationBoundary>
    </div>
  )
}
