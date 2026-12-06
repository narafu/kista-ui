'use client'

import { useRouter } from 'next/navigation'
import { $api } from '@shared/api/client'
import { StrategyForm } from './StrategyForm'
import type { Strategy } from '@domains/strategy/model/types'
import type { BrokerCode } from '@domains/account/model/types'

interface Props {
  accountId: string
  broker?: BrokerCode
  /** 있으면 수정 모드 — 전략은 detail 캐시에서 읽는다 */
  strategyId?: string
}

export function StrategyFormPage({ accountId, broker, strategyId }: Props) {
  return strategyId
    ? <EditStrategyForm accountId={accountId} broker={broker} strategyId={strategyId} />
    : <StrategyFormShell accountId={accountId} broker={broker} />
}

function EditStrategyForm({ accountId, broker, strategyId }: Props & { strategyId: string }) {
  // 체결로 바뀌는 currentHoldings(시드 수정 가능 여부)·vr.value를 detail 캐시에서 읽어 체결 무효화에 따라간다
  const { data: strategy } = $api.useSuspenseQuery('get', '/api/trading-cycles/{id}', { params: { path: { id: strategyId } } })
  return <StrategyFormShell accountId={accountId} broker={broker} strategy={strategy} />
}

function StrategyFormShell({ accountId, broker, strategy }: { accountId: string; broker?: BrokerCode; strategy?: Strategy }) {
  const router = useRouter()
  const backHref = strategy
    ? `/accounts/${accountId}/strategies/${strategy.id}`
    : `/accounts/${accountId}`
  const handleDone = () => router.push(backHref)

  return (
    <StrategyForm
      accountId={accountId}
      broker={broker}
      initial={strategy}
      onSuccess={handleDone}
      onCancel={handleDone}
    />
  )
}
