'use client'

import Link from 'next/link'
import { useId, type ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { $api } from '@shared/api/client'
import { fmtDate } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { Badge } from '@shared/ui/Badge'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Surface } from '@shared/ui/Surface'
import { useAccountsQuery } from '@entities/account'
import { useMeta } from '@entities/meta'
import {
  CLOSED_NO_PRIVACY_BASE_MESSAGE,
  CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE,
  SKIP_REASON_LABELS,
  executedHeaderLabel,
  topOrderWarning,
  warningTone,
  type NextOrderPreview,
} from '@entities/order'
import { earliestNextExecution, type Strategy } from '@entities/strategy'
import { sortByTier, todayOrderTier } from './model/todayOrders'

type LabelOf = ReturnType<typeof useMeta>['labelOf']
type PreviewState = { data?: NextOrderPreview; isPending: boolean; isError: boolean }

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
  const rows = sortByTier(active, (s) => {
    const p = previews.get(s.id)
    return p?.isError && !p.data ? 'blocked' : todayOrderTier(s, p?.data)
  })

  const fallback = asyncFallback({
    isLoading: strategiesQuery.isLoading,
    isError: strategiesQuery.isError && !strategiesQuery.data,
    error: strategiesQuery.error,
    fallbackClassName: 'px-4 py-6',
  })

  return (
    <Surface as="section" size="flush" aria-labelledby={titleId} className="mb-4">
      <SectionTitle id={titleId} className="px-4 pt-4 pb-2">오늘의 주문</SectionTitle>
      {fallback ??
        (rows.length === 0 ? (
          <EmptyState variant="text" message="운영 중인 전략이 없습니다.">
            <Link href="/accounts" className="mt-2 block text-sm font-medium text-foreground hover:underline">계좌로 이동</Link>
          </EmptyState>
        ) : (
          <ul className="m-0 list-none divide-y divide-border p-0">
            {rows.map((s) => {
              const preview = previews.get(s.id)
              const warnings = s.type === 'DCA' ? [] : (preview?.data?.warnings ?? [])
              const nickname = accounts?.find((a) => a.id === s.accountId)?.nickname
              return (
                <li key={s.id}>
                  <Link href={`/accounts/${s.accountId}/strategies/${s.id}`} className="group block px-4 py-3 transition-colors active:bg-muted">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{s.ticker}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {nickname ? `${labelOf('strategyTypes', s.type)} · ${nickname}` : labelOf('strategyTypes', s.type)}
                        </p>
                      </div>
                      <div className="flex max-w-[55%] items-center gap-1 text-right text-sm">
                        <span className="min-w-0">
                          <OrderStatus strategy={s} preview={preview} labelOf={labelOf} />
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-brand-fg-soft" />
                      </div>
                    </div>
                    {warnings.map((w) => (
                      <p key={w.code} className={cn('mt-1 text-sm', warningTone(w.code) === 'error' ? 'text-status-error' : 'text-warn')}>
                        {w.detail}
                      </p>
                    ))}
                  </Link>
                </li>
              )
            })}
          </ul>
        ))}
    </Surface>
  )
}
