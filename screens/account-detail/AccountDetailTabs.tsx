'use client'

import { StrategyList } from '@domains/strategy/strategy-list/StrategyList'
import { $api } from '@shared/api/client'
import { XL_UP_QUERY } from '@shared/lib/breakpoints'
import { useMediaQueryOrUnknown } from '@shared/lib/hooks/use-media-query'
import { SegmentedTabs } from '@shared/ui/SegmentedTabs'
import type { Strategy } from '@domains/strategy/model/types'
import type { Account } from '@domains/account/model/types'
import { AccountSummaryCard } from './AccountSummaryCard'
import { TradesTab } from './TradesTab'

interface Props {
  account: Account
}

export function AccountDetailTabs({ account }: Props) {
  const { data, isError, error } = $api.useQuery('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } })
  // 서버는 화면 폭을 모른다(undefined) — 첫 페인트는 두 배치를 모두 보내 CSS로 고르고, 폭을 알면 맞는 하나만 남긴다
  const isXl = useMediaQueryOrUnknown(XL_UP_QUERY)

  const summary = <AccountSummaryCard account={account} />
  const strategies = <StrategyList accountId={account.id} strategies={data?.items as Strategy[] | undefined} isError={isError} error={error} />
  const trades = <TradesTab accountId={account.id} />

  return (
    <>
      {isXl !== true && (
        <SegmentedTabs
          aria-label="계좌 상세 탭"
          // 전략 목록과 주문 경고가 두 번째 탭에 숨지 않게 전략 탭을 먼저 연다
          defaultValue="strategy"
          // 계좌 탭의 금액·이력을 미리 받아 탭을 누르면 바로 보이게 한다
          keepMounted
          options={[
            { value: 'strategy', label: '전략', content: strategies },
            { value: 'summary', label: '계좌', content: <div className="space-y-4">{summary}{trades}</div> },
          ]}
          className="space-y-4 xl:hidden"
          listClassName="grid w-full grid-cols-2"
          itemClassName="text-sm"
        />
      )}
      {isXl !== false && (
        <div className="hidden xl:grid xl:grid-cols-2 xl:gap-6">
          <div className="space-y-6">
            {summary}
            {strategies}
          </div>
          {trades}
        </div>
      )}
    </>
  )
}
