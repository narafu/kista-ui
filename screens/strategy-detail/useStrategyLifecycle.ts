import { useState, type ComponentProps } from 'react'
import { useRouter } from 'next/navigation'

import { useManageStrategyMutations } from '@domains/strategy/manage-strategy/useManageStrategyMutations'
import type { Strategy } from '@domains/strategy/model/types'
import type { CloseStrategyDialog } from './CloseStrategyDialog'
import type { StrategyToggleProps } from './StrategyToggleButton'

interface Params {
  accountId: string
  broker: string | undefined
  strategy: Strategy
  hasHoldings: boolean
}

interface Lifecycle {
  toggle: StrategyToggleProps
  close: ComponentProps<typeof CloseStrategyDialog>
}

/** 일시중지·재개·종료를 한 묶음으로 다룬다 — 하나가 진행 중이면 나머지 버튼도 막는다 */
export function useStrategyLifecycle({ accountId, broker, strategy, hasHoldings }: Params): Lifecycle {
  const { push } = useRouter()
  const [closeOpen, setCloseOpen] = useState(false)
  const leave = () => push(`/accounts/${accountId}`)
  const { pause, resume, remove, archive, isPausing, isResuming, isDeleting, isArchiving } = useManageStrategyMutations({ onDeleted: leave, onArchived: leave })
  const toggling = isPausing || isResuming
  const busy = toggling || isDeleting || isArchiving

  return {
    toggle: {
      strategy,
      blocked: busy,
      label: toggling ? '처리 중…' : strategy.status === 'ACTIVE' ? '일시중지' : '재개',
      pause: { isPending: isPausing, mutate: pause },
      resume: { isPending: isResuming, mutate: resume },
    },
    close: {
      open: closeOpen,
      onOpenChange: setCloseOpen,
      ticker: strategy.ticker,
      broker,
      hasHoldings,
      onArchive: () => archive(strategy),
      onDelete: () => remove(strategy),
      disabled: busy,
      isArchiving,
      isDeleting,
    },
  }
}
