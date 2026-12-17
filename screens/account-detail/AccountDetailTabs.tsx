'use client'

import { StrategyList } from '@domains/strategy/strategy-list/StrategyList'
import { $api } from '@shared/api/client'
import type { Strategy } from '@domains/strategy/model/types'
import { AccountSummaryCard } from './AccountSummaryCard'
import { TradesTab } from './TradesTab'
import { SegmentedTabs } from '@shared/ui/SegmentedTabs'
import type { Account, AccountLedgerTotals } from '@domains/account/model/types'

interface Props {
  account: Account
  deposit?: number | null
  posEvalUsd?: number | null
  brokerTotalsError?: boolean
  onRetryBrokerTotals?: () => void
  ledgerTotals?: AccountLedgerTotals
  ledgerTotalsError?: boolean
}

export function AccountDetailTabs({ account, deposit, posEvalUsd, brokerTotalsError, onRetryBrokerTotals, ledgerTotals, ledgerTotalsError }: Props) {
  const { data, isError: strategiesError } = $api.useQuery('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } })
  const strategies = data?.items as Strategy[] | undefined
  const rightPanel = <TradesTab accountId={account.id} />

  const summary = (
    <AccountSummaryCard
      account={account}
      deposit={deposit}
      posEvalUsd={posEvalUsd}
      brokerTotalsError={brokerTotalsError}
      onRetryBrokerTotals={onRetryBrokerTotals}
      ledgerTotals={ledgerTotals}
      ledgerTotalsError={ledgerTotalsError}
    />
  )

  return (
    <div className="space-y-4">
      {/* 모바일: 계좌/전략 탭 — 데스크탑은 탭 없이 아래 그리드에 두 패널을 함께 보여준다 */}
      <SegmentedTabs
        aria-label="계좌 상세 탭"
        // 전략 목록과 주문 경고가 두 번째 탭에 숨지 않게 전략 탭을 먼저 연다
        defaultValue="strategy"
        options={[
          {
            value: 'strategy',
            label: '전략',
            content: <StrategyList accountId={account.id} strategies={strategies} isError={strategiesError} />,
          },
          {
            value: 'summary',
            label: '계좌',
            content: (
              <div className="space-y-4">
                {summary}
                {rightPanel}
              </div>
            ),
          },
        ]}
        className="space-y-4 xl:hidden"
        listClassName="grid w-full grid-cols-2"
        itemClassName="text-sm"
      />

      {/* 데스크탑: 전체 레이아웃 */}
      <div className="hidden xl:grid xl:grid-cols-2 xl:gap-6">
        <div className="space-y-6">
          {summary}
          <StrategyList accountId={account.id} strategies={strategies} isError={strategiesError} />
        </div>
        {rightPanel}
      </div>
    </div>
  )
}
