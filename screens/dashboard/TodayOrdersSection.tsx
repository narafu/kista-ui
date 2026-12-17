'use client'

import Link from 'next/link'
import { useId, type ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { $api } from '@shared/api/client'
import { fmtDate, todayKst } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Badge } from '@shared/ui/Badge'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { useMarketSessionQuery } from '@domains/market/hooks/useMarketQueries'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { CLOSED_NO_PRIVACY_BASE_MESSAGE, CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE, SKIP_REASON_LABELS } from '@domains/strategy/order/model/skipReason'
import { executedHeaderLabel } from '@domains/strategy/order/model/executedLabel'
import { topOrderWarning, warningTone } from '@domains/strategy/order/model/signal'
import { directionBadgeClass } from '@domains/strategy/trade/model/direction'
import { type NextOrderPreview } from '@domains/strategy/order/model/types'
import { earliestNextExecution } from '@domains/strategy/model/dcaFormat'
import { type Strategy } from '@domains/strategy/model/types'
import { sortByTier, todayOrderTier, type TodayOrderTier } from './model/todayOrders'

type LabelOf = ReturnType<typeof useMeta>['labelOf']
type PreviewState = { data?: NextOrderPreview; isPending: boolean; isError: boolean }

// 행 왼쪽 막대·상태 글자색 — 막힘은 서버 경고 tone(error/warn)을 따른다
const RAIL: Record<Exclude<TodayOrderTier, 'blocked'>, string> = {
  placed: 'border-l-status-ok',
  planned: 'border-l-info',
  none: 'border-l-transparent',
}
const STATUS_TEXT: Record<Exclude<TodayOrderTier, 'blocked'>, string> = {
  placed: 'font-medium text-status-ok',
  planned: 'font-medium text-info',
  none: 'text-muted-foreground',
}
// 상태별 소제목 — 개수가 제목 옆 요약을 대신한다
const GROUPS: { tier: Exclude<TodayOrderTier, 'none'>; label: string }[] = [
  { tier: 'blocked', label: '확인 필요' },
  { tier: 'placed', label: '접수' },
  { tier: 'planned', label: '예정' },
]
const GROUP_TEXT: Record<'placed' | 'planned', string> = { placed: 'text-status-ok', planned: 'text-info' }

// 금액·수량은 보이지 않는다 — 방향별 건수 칩과 서버 경고 문장(detail)만. '예정'은 소제목이 말한다
// 휴장 거래일은 제목 줄에 한 번 적고, 그와 다른 거래일만 행에 붙인다
function PlannedOrders({ preview, labelOf, showDate }: { preview: NextOrderPreview; labelOf: LabelOf; showDate: boolean }) {
  const counts = (['BUY', 'SELL'] as const)
    .map((d) => [d, preview.orders.filter((o) => o.direction === d).length] as const)
    .filter(([, n]) => n > 0)
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1 lg:justify-start">
      {showDate && <span>{fmtDate(preview.tradeDate)}</span>}
      {counts.map(([d, n]) => (
        <Badge key={d} tone="none" className={directionBadgeClass(d)}>{`${labelOf('orderDirections', d)} ${n}`}</Badge>
      ))}
    </span>
  )
}

type OrderStatusProps = { strategy: Strategy; preview: PreviewState | undefined; labelOf: LabelOf; tradeDate: string; closedTradeDate: string | null; isLoading: boolean }

function OrderStatus({ strategy, preview, labelOf, tradeDate, closedTradeDate, isLoading }: OrderStatusProps): ReactNode {
  if (isLoading) return '확인 중…'
  if (strategy.type === 'DCA') {
    const next = earliestNextExecution(strategy.dca?.rules ?? [])?.nextExecution
    if (!next) return '다음 판정 미정'
    return next.kstTradeDate === tradeDate ? '오늘 판정' : `다음 판정 ${fmtDate(next.kstTradeDate)}`
  }
  const data = preview?.data
  if (!data) return '주문 정보를 불러오지 못했습니다.'
  if (data.warnings.length > 0) {
    return labelOf('orderPreviewWarningCodes', topOrderWarning(data.warnings)?.code ?? data.warnings[0].code)
  }
  switch (todayOrderTier(strategy, data, tradeDate)) {
    case 'placed': return executedHeaderLabel(data.todayOrders)
    case 'planned': return <PlannedOrders preview={data} labelOf={labelOf} showDate={data.marketClosedToday && data.tradeDate !== closedTradeDate} />
    default: return skipLabel(data)?.split('\n')[0] ?? '예정된 주문이 없습니다.'
  }
}

// 휴장 중에는 "오늘은"이 어긋나는 사유만 상세 카드(NextOrderCard)와 같은 문구로 바꾼다
function skipLabel({ skipReason, marketClosedToday }: NextOrderPreview): string | null {
  if (!skipReason) return null
  if (marketClosedToday && skipReason === 'NO_PRIVACY_BASE') return CLOSED_NO_PRIVACY_BASE_MESSAGE
  if (marketClosedToday && skipReason === 'PRIVACY_BASE_BLOCKED') return CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE
  return SKIP_REASON_LABELS[skipReason]
}

export function TodayOrdersSection() {
  const titleId = useId()
  const { labelOf } = useMeta()
  const strategiesQuery = $api.useQuery('get', '/api/trading-cycles')
  // 계좌 조회는 DashboardContent가 맡는다 — 여기서 켜면 계좌 조회 실패 시 이 구역이 마운트될 때마다
  // 실패한 쿼리를 다시 불러 pending↔error(스켈레톤↔안내)가 반복된다. 캐시만 구독해 별칭을 읽는다
  const { data: accounts } = useAccountsQuery({ enabled: false })

  const active = strategiesQuery.data?.items.filter((s) => s.status === 'ACTIVE') ?? []
  // DCA 판정일은 서버 거래일과 비교한다 — KST 달력 날짜는 새벽 미국 장 마감 뒤 하루 늦어 오늘 밤 판정할 DCA를 접는다.
  // 서버가 인증 시 prefetch하고, 캐시가 없거나 오래됐으면 DCA가 있을 때만 클라이언트가 조회한다.
  // 받지 못하면(실패·구버전 null) 달력 날짜로 폴백한다
  const hasDca = active.some((s) => s.type === 'DCA')
  const { session, loading: sessionLoading } = useMarketSessionQuery({ enabled: hasDca })
  const tradeDate = session?.tradeDateKst ?? todayKst()
  const isDcaPending = sessionLoading && !session
  // DCA는 미리보기를 조회하지 않는다(D10)
  const previewIds = active.filter((s) => s.type !== 'DCA').map((s) => s.id)
  const previewQueries = useQueries({
    queries: previewIds.map((id) => $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id } } })),
  })
  const previews = new Map<string, PreviewState>(previewIds.map((id, i) => [id, previewQueries[i]]))
  // 상태를 아직 모르는 행 — 미리보기(DCA는 서버 거래일)를 받는 중이다
  const isLoadingRow = (s: Strategy) => (s.type === 'DCA' ? isDcaPending : previews.get(s.id)?.isPending === true)
  // 받는 중인 행은 소제목 없이 펼친 목록에 두고, 미리보기를 못 받은 행은 상태를 모르니 막힘과 같이 위로 올린다
  const tierOf = (s: Strategy): TodayOrderTier => {
    if (isLoadingRow(s)) return 'none'
    const p = previews.get(s.id)
    return p?.isError && !p.data ? 'blocked' : todayOrderTier(s, p?.data, tradeDate)
  }
  const rows = sortByTier(active, tierOf)
  // 휴장이면 예정 주문이 나갈 거래일 — 예정 행만 본다(주문 없는 행의 날짜로 제목 줄이 주문을 약속하지 않게). 전략마다 다르면 행마다 붙인다
  const closedDates = new Set(rows.flatMap((s) => {
    const data = previews.get(s.id)?.data
    return data?.marketClosedToday && tierOf(s) === 'planned' ? [data.tradeDate] : []
  }))
  const closedTradeDate = closedDates.size === 1 ? [...closedDates][0] : null
  // 주문 없는 전략은 접어 둔다 — 받는 중인 행은 상태를 모르니 펼친 목록에 둔다
  const isIdle = (s: Strategy) => tierOf(s) === 'none' && !isLoadingRow(s)
  const shown = rows.filter((s) => !isIdle(s))
  const idle = rows.filter(isIdle)
  // 막힘 행의 막대 색 — 서버 경고 중 가장 높은 tone, 미리보기 실패는 warn
  const blockedTone = (s: Strategy) => {
    const warnings = s.type === 'DCA' ? [] : (previews.get(s.id)?.data?.warnings ?? [])
    return warnings.length > 0 ? (topOrderWarning(warnings)?.tone ?? 'warn') : 'warn'
  }
  const groups = GROUPS.map((g) => {
    const items = shown.filter((s) => tierOf(s) === g.tier)
    const tone = g.tier === 'blocked' ? (items.some((s) => blockedTone(s) === 'error') ? 'text-status-error' : 'text-warn') : GROUP_TEXT[g.tier]
    return { ...g, items, tone }
  }).filter((g) => g.items.length > 0)
  // 미리보기(DCA는 서버 거래일)를 받는 중인 행은 상태를 모르니 소제목 없이 그룹 뒤에 둔다
  const pending = shown.filter((s) => tierOf(s) === 'none')

  const fallback = asyncFallback({
    isLoading: strategiesQuery.isLoading,
    isError: strategiesQuery.isError && !strategiesQuery.data,
    error: strategiesQuery.error,
    fallbackClassName: 'px-4 py-6',
  })

  const renderRow = (s: Strategy) => {
    const preview = previews.get(s.id)
    const tier = tierOf(s)
    const warnings = s.type === 'DCA' ? [] : (preview?.data?.warnings ?? [])
    const topTone = blockedTone(s)
    const nickname = accounts?.find((a) => a.id === s.accountId)?.nickname
    return (
      <li key={s.id}>
        {/* 모바일: [종목/유형·별칭 | 상태 | ›] 아래 경고 블록. PC: 종목 | 유형·별칭 | 상태 | 경고 문장 | › 한 줄 */}
        <Link
          href={`/accounts/${s.accountId}/strategies/${s.id}`}
          className={cn(
            'group grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 border-l-[3px] px-4 py-3 transition-colors active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            // 행마다 grid가 따로라 상태 열을 auto로 두면 경고 문장 시작점이 행마다 달라진다 — 고정 폭
            'lg:grid-cols-[5rem_12rem_10rem_minmax(0,1fr)_auto] lg:gap-x-4',
            tier === 'blocked' ? (topTone === 'error' ? 'border-l-status-error' : 'border-l-warn') : RAIL[tier],
          )}
        >
          <div className="min-w-0 lg:contents">
            <p className="truncate font-semibold tabular-nums">{s.ticker}</p>
            <p className="truncate text-sm text-muted-foreground">
              {nickname ? `${labelOf('strategyTypes', s.type)} · ${nickname}` : labelOf('strategyTypes', s.type)}
            </p>
          </div>
          <span
            className={cn(
              'min-w-0 max-w-44 text-right text-sm lg:max-w-none lg:text-left',
              tier === 'blocked' ? cn('font-semibold', topTone === 'error' ? 'text-status-error' : 'text-warn') : STATUS_TEXT[tier],
            )}
          >
            <OrderStatus strategy={s} preview={preview} labelOf={labelOf} tradeDate={tradeDate} closedTradeDate={closedTradeDate} isLoading={isLoadingRow(s)} />
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-brand-fg-soft lg:col-start-5 lg:row-start-1" />
          {warnings.length > 0 && (
            <div
              className={cn(
                'col-span-full mt-2 space-y-1 rounded-md px-3 py-2 text-sm',
                'lg:col-span-1 lg:col-start-4 lg:row-start-1 lg:mt-0 lg:bg-transparent lg:p-0',
                topTone === 'error' ? 'bg-status-error-bg' : 'bg-warn-bg',
              )}
            >
              {warnings.map((w) => (
                <p key={w.code} className={warningTone(w.code) === 'error' ? 'text-status-error' : 'text-warn'}>
                  {w.detail}
                </p>
              ))}
            </div>
          )}
        </Link>
      </li>
    )
  }

  return (
    <Surface as="section" size="flush" aria-labelledby={titleId} className="mb-4 overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 pt-4 pb-3 lg:justify-start">
        <SectionTitle id={titleId}>오늘의 주문</SectionTitle>
        {closedTradeDate && <p className="text-sm text-muted-foreground">{`미국 휴장 · ${fmtDate(closedTradeDate)} 주문`}</p>}
      </div>
      {fallback ??
        (rows.length === 0 ? (
          <EmptyState variant="text" message="운영 중인 전략이 없습니다.">
            <Link href="/accounts" className="mt-2 block text-sm font-medium text-foreground hover:underline">계좌로 이동</Link>
          </EmptyState>
        ) : (
          <>
            {groups.map((g) => (
              <div key={g.tier}>
                <h3 className={cn('border-t border-border bg-muted px-4 py-2 text-xs font-semibold', g.tone)}>{`${g.label} ${g.items.length}`}</h3>
                <ul className="m-0 list-none divide-y divide-border border-t border-border p-0">{g.items.map(renderRow)}</ul>
              </div>
            ))}
            {pending.length > 0 && (
              <ul className="m-0 list-none divide-y divide-border border-t border-border p-0">{pending.map(renderRow)}</ul>
            )}
            {idle.length > 0 && (
              <details className={cn('group/idle', shown.length > 0 && 'border-t border-border')}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  오늘 주문 없는 전략 {idle.length}개
                  <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open/idle:rotate-180 motion-reduce:transition-none" />
                </summary>
                <ul className="m-0 list-none divide-y divide-border border-t border-border p-0">{idle.map(renderRow)}</ul>
              </details>
            )}
          </>
        ))}
    </Surface>
  )
}
