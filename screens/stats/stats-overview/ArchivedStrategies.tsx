'use client'

import { useState } from 'react'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import type { Account } from '@domains/account/model/types'
import type { Strategy } from '@domains/strategy/model/types'
import { DeleteStrategyDialog } from '@domains/strategy/manage-strategy/DeleteStrategyDialog'
import { useManageStrategyMutations } from '@domains/strategy/manage-strategy/useManageStrategyMutations'
import { Badge } from '@shared/ui/Badge'

interface Props {
  strategies: Strategy[]
  accountsById: Map<string, Account>
}

interface RowProps {
  strategy: Strategy
  account?: Account
  open: boolean
  onOpenChange: (open: boolean) => void
  onRemove: (strategy: Strategy) => void
  isDeleting: boolean
}

function ArchivedRow({ strategy, account, open, onOpenChange, onRemove, isDeleting }: RowProps) {
  const { labelOf } = useMeta()
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        {account && <Badge tone="neutral" size="sm" overflow="truncate">{account.nickname}</Badge>}
        <Badge tone="brand" size="sm">{labelOf('strategyTypes', strategy.type)}</Badge>
        <span className="font-medium">{strategy.ticker}</span>
      </div>
      <div className="flex w-20 shrink-0">
        <DeleteStrategyDialog
          open={open}
          onOpenChange={onOpenChange}
          ticker={strategy.ticker}
          broker={account?.broker}
          onConfirm={() => onRemove(strategy)}
          disabled={isDeleting}
          isArchived
          triggerAriaLabel={`${strategy.ticker} 종료된 전략 삭제`}
        />
      </div>
    </li>
  )
}

// 보관된 전략이 없으면 섹션 자체를 그리지 않는다
export function ArchivedStrategies({ strategies, accountsById }: Props) {
  // 훅 묶음은 행마다 만들지 않고 섹션에서 한 번만 — 열린 다이얼로그는 행 id로 추적
  const [openId, setOpenId] = useState<string | null>(null)
  const { remove, isDeleting } = useManageStrategyMutations({ onDeleted: () => setOpenId(null) })
  if (strategies.length === 0) return null
  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <SectionTitle className="px-4 pb-3">종료된 전략</SectionTitle>
      <div>
        <ul className="divide-y border-t">
          {strategies.map((strategy) => (
            <ArchivedRow
              key={strategy.id}
              strategy={strategy}
              account={accountsById.get(strategy.accountId)}
              open={openId === strategy.id}
              onOpenChange={(next) => setOpenId(next ? strategy.id : null)}
              onRemove={remove}
              isDeleting={isDeleting}
            />
          ))}
        </ul>
      </div>
    </Surface>
  )
}
