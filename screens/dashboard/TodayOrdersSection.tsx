'use client'

import Link from 'next/link'
import { useId, type ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { $api } from '@shared/api/client'
import { fmtDate } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Badge } from '@shared/ui/Badge'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'
import { useAccountsQuery } from '@domains/account/hooks/useAccountQueries'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { CLOSED_NO_PRIVACY_BASE_MESSAGE, CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE, SKIP_REASON_LABELS } from '@domains/strategy/order/model/skipReason'
import { executedHeaderLabel } from '@domains/strategy/order/model/executedLabel'
import { topOrderWarning, warningTone } from '@domains/strategy/order/model/signal'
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
const STATUS_TEXT: Record<TodayOrderTier, string> = {
  blocked: '',
  placed: 'font-medium text-status-ok',
  planned: 'font-medium text-info',
  none: 'text-muted-foreground',
}
const SUMMARY: { tier: Exclude<TodayOrderTier, 'none'>; label: string }[] = [
  { tier: 'blocked', label: '확인 필요' },
  { tier: 'placed', label: '접수' },
  { tier: 'planned', label: '예정' },
]

// 금액·수량은 보이지 않는다 — 상태 한 줄과 서버 경고 문장(detail)만
function plannedLabel(preview: NextOrderPreview, labelOf: LabelOf): string {
  const counts = (['BUY', 'SELL'] as const)
    .map((d) => [d, preview.orders.filter((o) => o.direction === d).length] as const)
    .filter(([, n]) => n > 0)
    .map(([d, n]) => `${labelOf('orderDirections', d)} ${n}`)
  return `${preview.marketClosedToday ? `${fmtDate(preview.tradeDate)} ` : ''}${counts.join(' · ')} 예정`
}

function OrderStatus({ strategy, preview, labelOf }: { strategy: Strategy; preview: PreviewState | undefined; labelOf: LabelOf }): ReactNode {
  if (strategy.type === 'DCA') {
    const next = earliestNextExecution(strategy.dca?.rules ?? [])?.nextExecution
    return next ? `다음 판정 ${fmtDate(next.kstTradeDate)}` : '다음 판정 미정'
  }
  const data = preview?.data
  if (!data) return preview?.isError ? '주문 정보를 불러오지 못했습니다.' : '확인 중…'
  if (data.warnings.length > 0) {
    const top = topOrderWarning(data.warnings)
    return <Badge tone={top?.tone ?? 'warn'} size="sm">{labelOf('orderPreviewWarningCodes', top?.code ?? data.warnings[0].code)}</Badge>
  }
  switch (todayOrderTier(strategy, data)) {
    case 'placed': return executedHeaderLabel(data.todayOrders)
    case 'planned': return plannedLabel(data, labelOf)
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
  // DCA는 미리보기를 조회하지 않는다(D10)
  const previewIds = active.filter((s) => s.type !== 'DCA').map((s) => s.id)
  const previewQueries = useQueries({
    queries: previewIds.map((id) => $api.queryOptions('get', '/api/trading-cycles/{id}/preview', { params: { path: { id } } })),
  })
  const previews = new Map<string, PreviewState>(previewIds.map((id, i) => [id, previewQueries[i]]))
  // 미리보기를 못 받은 행은 상태를 모르니 막힘과 같이 위로 올린다(로딩 중은 그대로)
  const tierOf = (s: Strategy): TodayOrderTier => {
    const p = previews.get(s.id)
    return p?.isError && !p.data ? 'blocked' : todayOrderTier(s, p?.data)
  }
  const rows = sortByTier(active, tierOf)
  // 주문 없는 전략은 접어 둔다 — 미리보기를 아직 받는 중인 행은 상태를 모르니 펼친 목록에 둔다
  const isIdle = (s: Strategy) => tierOf(s) === 'none' && !(s.type !== 'DCA' && previews.get(s.id)?.isPending)
  const shown = rows.filter((s) => !isIdle(s))
  const idle = rows.filter(isIdle)
  // 막힘 행의 막대 색 — 서버 경고 중 가장 높은 tone, 미리보기 실패는 warn
  const blockedTone = (s: Strategy) => {
    const warnings = s.type === 'DCA' ? [] : (previews.get(s.id)?.data?.warnings ?? [])
    return warnings.length > 0 ? (topOrderWarning(warnings)?.tone ?? 'warn') : 'warn'
  }
  // DCA의 '예정'은 다음 판정일이 오늘이 아닐 수 있어 오늘 주문 요약에서 뺀다
  const counted = shown.filter((s) => s.type !== 'DCA')
  const counts = SUMMARY.map((c) => {
    const hit = counted.filter((s) => tierOf(s) === c.tier)
    const tone = c.tier === 'blocked' ? (hit.some((s) => blockedTone(s) === 'error') ? 'error' : 'warn') : c.tier === 'placed' ? 'ok' : 'info'
    return { ...c, n: hit.length, tone } as const
  }).filter((c) => c.n > 0)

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
            'lg:grid-cols-[5rem_12rem_auto_minmax(0,1fr)_auto] lg:gap-x-4',
            tier === 'blocked' ? (topTone === 'error' ? 'border-l-status-error' : 'border-l-warn') : RAIL[tier],
          )}
        >
          <div className="min-w-0 lg:contents">
            <p className="truncate font-semibold tabular-nums">{s.ticker}</p>
            <p className="truncate text-sm text-muted-foreground">
              {nickname ? `${labelOf('strategyTypes', s.type)} · ${nickname}` : labelOf('strategyTypes', s.type)}
            </p>
          </div>
          <span className={cn('min-w-0 max-w-44 text-right text-sm lg:max-w-none lg:text-left', STATUS_TEXT[tier])}>
            <OrderStatus strategy={s} preview={preview} labelOf={labelOf} />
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
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2">
        <SectionTitle id={titleId}>오늘의 주문</SectionTitle>
        {!fallback && counts.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {counts.map((c) => (
              <Badge key={c.tier} tone={c.tone}>{`${c.label} ${c.n}`}</Badge>
            ))}
          </div>
        )}
      </div>
      {fallback ??
        (rows.length === 0 ? (
          <EmptyState variant="text" message="운영 중인 전략이 없습니다.">
            <Link href="/accounts" className="mt-2 block text-sm font-medium text-foreground hover:underline">계좌로 이동</Link>
          </EmptyState>
        ) : (
          <>
            {shown.length > 0 && <ul className="m-0 list-none divide-y divide-border p-0">{shown.map(renderRow)}</ul>}
            {idle.length > 0 && (
              <details className={cn('group/idle', shown.length > 0 && 'border-t border-border')}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  주문 없는 전략 {idle.length}개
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
