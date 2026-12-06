import type { Metadata } from 'next'
import { dehydrate } from '@tanstack/react-query'
import { notFound } from 'next/navigation'
import { StrategyDetailContent } from '@screens/strategy-detail/StrategyDetailContent'
import { requirePageToken } from '@shared/lib/auth/token'
import { createServerApi } from '@shared/api/client'
import { ApiError } from '@shared/api/errors'
import type { Account } from '@domains/account/model/types'
import { isOpenableStrategy, nullIfMissingStrategy } from '@domains/strategy/model/serverLookup'
import { type Strategy } from '@domains/strategy/model/types'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'

interface Props {
  params: Promise<{ id: string; sid: string }>
}

export const metadata: Metadata = {
  title: '전략 상세',
  description: '전략 상세 정보 및 다음 주문 미리보기',
}

export default async function StrategyDetailPage({ params }: Props) {
  const { params: { id, sid }, token } = await requirePageToken(params)

  const queryClient = createQueryClient()
  const serverApi = createServerApi(token)
  const notFoundAsNull = (e: unknown) => {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
  const [accountResult, strategyResult] = await Promise.allSettled([
    queryClient.fetchQuery(serverApi.queryOptions('get', '/api/accounts/{id}', { params: { path: { id } } })).catch(notFoundAsNull),
    queryClient.fetchQuery(serverApi.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: sid } } })).catch(nullIfMissingStrategy),
  ])
  if (accountResult.status === 'rejected') throw accountResult.reason
  if (strategyResult.status === 'rejected') throw strategyResult.reason
  const account = accountResult.value as Account | null
  const strategy = strategyResult.value as Strategy | null

  // 다른 계좌의 전략·보관 전략은 없는 화면으로 본다(옛 동작: 그 계좌의 보관 제외 목록에서만 찾음)
  if (!account || !isOpenableStrategy(strategy, id)) {
    return notFound()
  }

  // "다음 주문" 배너·데이터가 하이드레이션 이후 재요청 없이 첫 페인트부터 보이도록 서버에서 미리 조회
  // DCA 상세에는 다음 주문 카드가 없다(제품 결정 D10, 서버 미리보기는 DCA도 지원) — 쓰지 않는 조회는 생략
  if (strategy.type !== 'DCA') {
    await queryClient.prefetchQuery(serverApi.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategy.id } } })).catch(() => undefined)
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <StrategyDetailContent accountId={id} strategyId={sid} />
    </HydrationBoundary>
  )
}
