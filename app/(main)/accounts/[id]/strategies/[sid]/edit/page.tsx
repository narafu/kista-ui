import { dehydrate } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { $api } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { StrategyFormPage } from '@domains/strategy/create-strategy/StrategyFormPage'
import { loadAccountAndStrategyForEdit } from '@domains/strategy/create-strategy/model/loadStrategyFormContext'
import { requirePageToken } from '@shared/lib/auth/token'

interface Props {
  params: Promise<{ id: string; sid: string }>
}

export const metadata: Metadata = {
  title: '전략 수정',
  description: '전략 설정을 변경합니다',
}

export default async function EditStrategyPage({ params }: Props) {
  const { params: { id, sid }, token } = await requirePageToken(params)

  const context = await loadAccountAndStrategyForEdit(id, sid, token)
  if (!context) {
    return notFound()
  }
  const { account, strategy } = context
  // VR은 수정 화면이 없다 — 재설정 화면이 대신한다
  if (strategy.type === 'VR') {
    redirect(`/accounts/${id}/strategies/${sid}/reconfigure-vr`)
  }
  // 폼이 체결 민감 필드(currentHoldings·vr.value)를 detail 캐시로 읽으므로 첫 페인트용으로 심어 둔다
  const queryClient = createQueryClient()
  queryClient.setQueryData($api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: sid } } }).queryKey, strategy)

  return (
    <div className="max-w-lg mx-auto">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <PageHeader eyebrow={strategy.ticker} eyebrowHref={`/accounts/${id}/strategies/${sid}`} title="전략 수정" description="전략 매매 조건 변경" />
        <StrategyFormPage accountId={id} strategyId={sid} broker={account.broker} />
      </HydrationBoundary>
    </div>
  )
}
