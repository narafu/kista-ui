'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { earliestNextExecution } from '@domains/strategy/model/dcaFormat'
import { isScheduledStart, scheduledStartBadgeLabel } from '@domains/strategy/model/scheduled-start'
import type { Account } from '@domains/account/model/types'
import type { Strategy } from '@domains/strategy/model/types'
import { Badge } from '@shared/ui/Badge'
import { fmtDecimal, fmtMonthDay } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'

const EMPTY_STRATEGIES: Strategy[] = []

const CHEVRON = <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-brand-fg-soft" />

// 전략 한 줄 — 계좌 상세의 StrategyCard가 보이는 것 중 상태·회차(DCA는 다음 판정일)만 고른다. 주문 신호는 전략 상세에서 본다
function StrategyRow({ accountId, strategy }: { accountId: string; strategy: Strategy }) {
  const { findStrategyType, labelOf } = useMeta()
  const statusLabel = strategy.status === 'ACTIVE' ? null : labelOf('strategyStatuses', strategy.status)
  const usesDivisionCount = (findStrategyType(strategy.type)?.divisionCounts?.length ?? 0) > 0
  const round = usesDivisionCount && (strategy.currentRound ?? 0) > 0 ? `${fmtDecimal(strategy.currentRound!, 1)}회차` : null
  // DCA 카드와 같다 — 일시중지 중에는 상태 배지가 말하므로 날짜를 보이지 않고, 정해진 날이 없으면 "미정"
  const dcaNext = strategy.type === 'DCA' && strategy.dca && strategy.status !== 'PAUSED' ? earliestNextExecution(strategy.dca.rules)?.nextExecution ?? null : undefined
  const meta = round ?? (dcaNext === undefined ? null : `다음 판정 ${dcaNext ? fmtMonthDay(dcaNext.kstTradeDate) : '미정'}`)

  return (
    <li className="border-t border-border">
      <Link
        href={`/accounts/${accountId}/strategies/${strategy.id}`}
        data-testid={`account-strategy-row-${strategy.id}`}
        className="group relative flex items-center gap-2 pl-5 pr-4 py-2.5 lg:pl-6 lg:pr-5 hover:bg-muted/40 active:bg-muted transition-colors"
      >
        {/* 상태 띠 — StrategyCard와 같은 색(strategyStatusAccent: 운영중 외는 muted-foreground) */}
        {statusLabel && <span data-testid="strategy-status-strip" className="absolute left-0 top-0 bottom-0 w-[3px] bg-muted-foreground" />}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="font-bold text-sm text-foreground">{strategy.ticker}</span>
          <Badge tone="brand" size="sm">{labelOf('strategyTypes', strategy.type)}</Badge>
          {statusLabel && <Badge tone="neutral" size="sm">{statusLabel}</Badge>}
          {isScheduledStart(strategy) && (
            <Badge tone="none" size="sm" className="bg-info-bg text-info">{scheduledStartBadgeLabel(strategy.startDate!)}</Badge>
          )}
        </div>
        {meta && <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-foreground">{meta}</span>}
        {CHEVRON}
      </Link>
    </li>
  )
}

interface Props {
  account: Account
}

// 카드는 링크가 아니다 — 머리는 계좌 상세, 전략 줄은 전략 상세로 각각 간다(링크 중첩 금지)
export function AccountCard({ account }: Props) {
  const strategiesQuery = $api.useQuery('get', '/api/accounts/{accountId}/trading-cycles', { params: { path: { accountId: account.id } } })
  const strategies = (strategiesQuery.data?.items as Strategy[] | undefined) ?? EMPTY_STRATEGIES
  const { findBroker, labelOf } = useMeta()
  const brokerLabel = findBroker(account.broker)?.label ?? account.broker
  const expiry = account.apiKeyExpiry?.status === 'EXPIRED' || account.apiKeyExpiry?.status === 'EXPIRING' ? account.apiKeyExpiry.status : null
  // 조회 전·실패를 "전략 미등록"으로 오인하지 않도록 빈 목록일 때의 문구를 상태별로 나눈다
  const strategiesFailed = !strategiesQuery.data && strategiesQuery.isError
  const emptyLabel = strategiesFailed
    ? '전략 조회 실패'
    : !strategiesQuery.data && strategiesQuery.isPending ? '불러오는 중…' : '전략 미등록'

  // 계좌 상세(머리 링크) hover만 카드 전체를 StrategyCard와 같은 장미색 테두리·그림자로 — 전략 줄 hover는 그 줄 배경만 바꿔 어느 쪽으로 가는지 구분한다. hover: 변형처럼 (hover:hover) 기기에만 걸어 터치 후 테두리가 남지 않게 한다
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card shadow-card overflow-hidden [@media(hover:hover)]:has-[>a:hover]:border-rose-300 [@media(hover:hover)]:has-[>a:hover]:shadow-rose transition-[border-color,box-shadow]">
      <Link href={`/accounts/${account.id}`} className="group block pl-5 pr-4 py-3 lg:pl-6 lg:pr-5 lg:pt-4 active:bg-muted transition-colors">
        <div className="flex items-center gap-2 mb-1.5 lg:mb-2.5">
          <span className="-ml-2 inline-flex items-center px-2 h-[19px] rounded-sm text-xs font-semibold shrink-0 bg-accent text-accent-foreground">
            {brokerLabel}
          </span>
          {expiry && (
            <Badge tone={expiry === 'EXPIRED' ? 'error' : 'warn'} size="sm">{labelOf('apiKeyExpiryStatuses', expiry)}</Badge>
          )}
          <span className="ml-auto">{CHEVRON}</span>
        </div>
        <p className="font-bold text-base lg:text-xl text-foreground leading-tight tracking-tight truncate">{account.nickname}</p>
      </Link>

      {strategies.length > 0 ? (
        <ul aria-label={`${account.nickname} 전략`}>
          {strategies.map((s) => <StrategyRow key={s.id} accountId={account.id} strategy={s} />)}
        </ul>
      ) : (
        <p className={cn('border-t border-border pl-5 pr-4 py-2.5 lg:pl-6 text-sm', strategiesFailed ? 'text-status-error' : 'text-muted-foreground')}>{emptyLabel}</p>
      )}
    </div>
  )
}
