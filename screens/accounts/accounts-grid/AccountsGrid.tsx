'use client'

import { useState } from 'react'
import { AccountCard } from '@screens/accounts/account-card/AccountCard'
import type { Account } from '@domains/account/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { useUrlState } from '@shared/lib/hooks/use-url-state'
import { ACCOUNTS_GRID_CLASS } from './AccountsGridSkeleton'
import { Button } from '@/components/ui/button'

const PAGE_SIZE = 12
const ALL = 'ALL'

interface Props {
  accounts: Account[]
}

function AccountCards({ accounts }: Props) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const visible = accounts.slice(0, visibleCount)
  const hasMore = visibleCount < accounts.length

  return (
    <div>
      <div className={ACCOUNTS_GRID_CLASS}>
        {visible.map((account) => (
          <AccountCard key={account.id} account={account} />
        ))}
      </div>
      {hasMore && (
        <div className="flex justify-center mt-6">
          <Button type="button" variant="outline" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}>
            더 보기 ({accounts.length - visibleCount}개 남음)
          </Button>
        </div>
      )}
    </div>
  )
}

export function AccountsGrid({ accounts }: Props) {
  const [param, setParam] = useUrlState('broker')
  const { findBroker } = useMeta()

  // 계좌 목록 등장 순서대로 증권사를 모은다
  const brokers = new Set<string>(accounts.map((a) => a.broker))

  const broker = param && brokers.has(param) ? param : ALL
  const filtered = broker === ALL ? accounts : accounts.filter((a) => a.broker === broker)

  return (
    <div className="space-y-4">
      {brokers.size > 1 && (
        <div className="overflow-x-auto">
          <SegmentedToggle
            aria-label="증권사 필터"
            options={[
              { value: ALL, label: '전체' },
              ...[...brokers].map((code) => ({ value: code, label: findBroker(code)?.label ?? code })),
            ]}
            value={broker}
            onChange={(next) => setParam(next === ALL ? null : next)}
          />
        </div>
      )}
      <AccountCards key={broker} accounts={filtered} />
    </div>
  )
}
