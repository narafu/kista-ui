import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { notFound } from 'next/navigation'
import { AccountDetailContent } from '@screens/account-detail/AccountDetailContent'
import { requirePageToken } from '@shared/lib/auth/token'
import { isMockBroker } from '@shared/lib/api-schema'
import { createServerApi } from '@shared/api/client'
import { ApiError } from '@shared/api/errors'
import type { Account } from '@domains/account/model/types'
import { seedOrderPreviews } from '@domains/strategy/order/model/seedOrderPreviews'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

interface Props {
  params: Promise<{ id: string }>
}

export const metadata: Metadata = {
  title: '계좌 상세',
  description: '계좌 포트폴리오 및 거래 내역',
}

export default async function AccountDetailPage({ params }: Props) {
  const { params: { id }, token } = await requirePageToken(params)

  const queryClient = createQueryClient()
  const serverApi = createServerApi(token)
  const accountPath = { params: { path: { id } } }
  const account = (await queryClient
    .fetchQuery(serverApi.queryOptions('get', '/api/accounts/{id}', accountPath))
    .catch((e) => {
      if (e instanceof ApiError && e.status === 404) return null
      throw e
    })) as Account | null
  if (!account) {
    return notFound()
  }
  const accountIdPath = { params: { path: { accountId: id } } }

  const strategiesPromise = queryClient
    .prefetchQuery(serverApi.queryOptions('get', '/api/accounts/{accountId}/trading-cycles', accountIdPath))
    .catch(() => undefined)
  // 전략별 다음 주문 미리보기 — 서버에서 미리 채워 카드 목록의 배지·배너가 첫 페인트부터 보이게 함 (계좌 단위 배치 조회 1회)
  const previewsPromise = queryClient
    .fetchQuery(serverApi.queryOptions('get', '/api/accounts/{accountId}/trading-cycles/previews', accountIdPath))
    .catch(() => ({}))

  // MOCK은 증권사 실시간 포트폴리오 대상이 아니다
  const portfolioPromise = isMockBroker(account.broker)
    ? undefined
    : queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/accounts/{accountId}/portfolio', accountIdPath)).catch(() => undefined)

  const [previewsByStrategyId] = await Promise.all([previewsPromise, strategiesPromise, portfolioPromise])

  seedOrderPreviews(queryClient, serverApi, previewsByStrategyId)
  // 배치 응답은 전략별 키에 심었다 — 배치 키까지 dehydrate하면 같은 미리보기를 두 번 보낸다
  queryClient.removeQueries({ queryKey: serverApi.queryOptions('get', '/api/accounts/{accountId}/trading-cycles/previews', accountIdPath).queryKey })

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AccountDetailContent accountId={id} />
    </HydrationBoundary>
  )
}
