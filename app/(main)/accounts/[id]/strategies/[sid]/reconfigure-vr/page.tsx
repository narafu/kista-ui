import { dehydrate } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { $api } from '@shared/api/client'
import { HydrationBoundary } from '@shared/lib/query/HydrationBoundary'
import { createQueryClient } from '@shared/lib/query/createQueryClient'
import { PageHeader } from '@shared/ui/page-header/PageHeader'
import { actionState } from '@domains/strategy/model/actionState'
import { loadStrategyForAccount } from '@domains/strategy/create-strategy/model/loadStrategyFormContext'
import { ReconfigureVrForm } from '@domains/strategy/reconfigure-vr/ReconfigureVrForm'
import { hasVr } from '@domains/strategy/reconfigure-vr/model/reconfigureVrStrategy'
import { requirePageToken } from '@shared/lib/auth/token'

interface Props {
  params: Promise<{ id: string; sid: string }>
}

export const metadata: Metadata = {
  title: 'VR 재설정',
  description: 'VR 전략의 밴드 폭·주기·램프 파라미터를 재설정합니다',
}

export default async function ReconfigureVrPage({ params }: Props) {
  const { params: { id, sid }, token } = await requirePageToken(params)

  const strategy = await loadStrategyForAccount(id, sid, token)
  if (!strategy || !hasVr(strategy)) {
    return notFound()
  }
  // 보관 등 서버가 재설정을 허용하지 않는 전략은 직접 진입해도 상세로 보낸다
  if (actionState(strategy, 'RESET_VR').kind !== 'allowed') {
    redirect(`/accounts/${id}/strategies/${sid}`)
  }

  // 폼이 전략을 단건 캐시로 읽는다(수정 화면과 같은 방식) — 첫 페인트용으로 심어 둔다
  const queryClient = createQueryClient()
  queryClient.setQueryData($api.queryOptions('get', '/api/trading-cycles/{id}', { params: { path: { id: sid } } }).queryKey, strategy)

  return (
    <div className="max-w-lg mx-auto">
      <HydrationBoundary state={dehydrate(queryClient)}>
        <PageHeader eyebrow={strategy.ticker} eyebrowHref={`/accounts/${id}/strategies/${sid}`} title="VR 재설정" description="밴드 폭·주기·램프 재설정. 투자금 추가·인출은 전략 상세에서 합니다." />
        <ReconfigureVrForm accountId={id} strategyId={sid} />
      </HydrationBoundary>
    </div>
  )
}
