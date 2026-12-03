'use client'

import { useRef } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { Badge } from '@shared/ui/Badge'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { EmptyState } from '@shared/ui/EmptyState'
import type { Strategy } from '@entities/strategy'
import { hasWarning } from '@entities/order'
import type { NextOrderPreview, OrderWarning } from '@entities/order'
import { CLOSED_NO_PRIVACY_BASE_MESSAGE, CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE, directionUnplacedMessage, estimateSubtitle, pausedSkipReasonLabel, previewErrorMsg, SKIP_REASON_LABELS } from './orderBannerCopy'
import { OrderRows } from './OrderRows'
import { Button } from '@/components/ui/button'
import { isMockBroker, type OrderDirection } from '@shared/lib/api-schema'
import { useMeta } from '@entities/meta'
import { XL_UP_QUERY } from '@shared/lib/breakpoints'
import { useMediaQuery } from '@shared/lib/hooks/use-media-query'
import { useScrolledToEnd } from '@shared/lib/hooks/use-scrolled-to-end'

interface Props {
  strategy: Strategy
  broker?: string
  preview: NextOrderPreview | undefined
  isLoadingPreview: boolean
  isPreviewError: boolean
  previewError: unknown
  mode: 'preview' | 'executed'
  canExecute: boolean
  bannerText: string | null
}

// executed 모드에서만 의미 있음: preview 모드는 "아직 시도 안 함"과 "전량 거절"을 구분할 수 없다
function getUnplacedDirections(mode: 'preview' | 'executed', preview: NextOrderPreview | undefined): OrderDirection[] {
  if (mode !== 'executed') return []
  return [...(hasWarning(preview, 'BUY_UNPLACED') ? (['BUY'] as const) : []), ...(hasWarning(preview, 'SELL_UNPLACED') ? (['SELL'] as const) : [])]
}

interface ExecutedBodyProps {
  placedOrders: NextOrderPreview['todayOrders']
  orders: NextOrderPreview['orders']
  unplacedDirections: OrderDirection[]
  warnings: OrderWarning[]
  onCancelAll: () => void
  cancelAllPending: boolean
  onCancelOne: (id: string) => void
  cancellingId: string | null | undefined
  cancelPending: boolean
}

// SUBMITTING은 접수 결과 미확정이라 "접수됨"에 섞지 않고 따로 센다
export function executedHeaderLabel(placedOrders: NextOrderPreview['todayOrders']): string {
  if (placedOrders.length === 0) return '접수됨'
  const submitting = placedOrders.filter((o) => o.status === 'SUBMITTING').length
  const placed = placedOrders.length - submitting
  if (submitting === 0) return `${placed}건 접수됨`
  return placed > 0 ? `${placed}건 접수됨 · ${submitting}건 접수 중` : `${submitting}건 접수 중`
}

function ExecutedBody({ placedOrders, orders, unplacedDirections, warnings, onCancelAll, cancelAllPending, onCancelOne, cancellingId, cancelPending }: ExecutedBodyProps) {
  const { labelOf } = useMeta()
  // 마감 접수가 아직 없으면 AT_CLOSE 계획은 접수 시점 전이다(예: INFINITE 개장 매도 선접수 후 마감 배치 대상 BUY) —
  // 서버 미접수 판정(OrderPreviewWarning)의 closePlaced와 같은 기준. 미접수 방향은 위 미접수 목록이 이미 보여주므로 뺀다
  const closePlaced = placedOrders.some((o) => o.timing === 'AT_CLOSE')
  const pendingOrders = closePlaced ? [] : orders.filter((o) => o.timing === 'AT_CLOSE' && !unplacedDirections.some((d) => d === o.direction))
  return (
    <div>
      <div className="flex items-center justify-between px-6 py-3 border-b border-border">
        <p className="text-base uppercase tracking-widest font-semibold text-info">{executedHeaderLabel(placedOrders)}</p>
        <Button variant="destructive" size="sm" onClick={onCancelAll} disabled={cancelAllPending}>
          {cancelAllPending ? '취소 중…' : '전체 취소'}
        </Button>
      </div>
      <OrderRows
        orders={placedOrders}
        onCancelOne={onCancelOne}
        cancellingId={cancellingId}
        cancelPending={cancelPending}
      />
      {unplacedDirections.length > 0 && (
        <div className="border-t border-border">
          <div className="flex flex-col gap-0.5 px-6 py-3 border-b border-border">
            {unplacedDirections.map((d) => (
              <p key={d} className="whitespace-pre-line text-base text-warn">
                {directionUnplacedMessage(d, warnings)}
              </p>
            ))}
          </div>
          <OrderRows orders={orders.filter((o) => unplacedDirections.some((d) => d === o.direction))} />
        </div>
      )}
      {pendingOrders.length > 0 && (
        <div className="border-t border-border">
          <p className="px-6 py-3 border-b border-border text-base text-muted-foreground">{labelOf('orderTimings', 'AT_CLOSE')} 예정</p>
          <OrderRows orders={pendingOrders} />
        </div>
      )}
    </div>
  )
}

interface PreviewBodyProps {
  preview: NextOrderPreview | undefined
  orders: NextOrderPreview['orders']
  isLoadingPreview: boolean
  isPreviewError: boolean
  previewError: unknown
  canExecute: boolean
}

function PreviewBody({ preview, orders, isLoadingPreview, isPreviewError, previewError, canExecute }: PreviewBodyProps) {
  const fallback = asyncFallback({ isLoading: isLoadingPreview, isError: isPreviewError, error: previewError, errorMessage: previewErrorMsg(previewError), fallbackClassName: 'px-6 py-4' })
  if (fallback) return fallback
  // 미리보기는 전략 상태·휴장 무관 강제 계산이라(kista-api: preview() "휴장·상태 무관 강제 계산"),
  // 일시중지 중에도 값이 나온다 — 그대로 노출하면 오늘 배치에서 실행될 주문처럼 오해할 수 있어 숨긴다
  // 사유가 있으면 "계획대로 진행" 안내가 사실과 어긋난다 — 예: 사이클 종료
  if (!canExecute) {
    const reason = preview?.marketClosedToday && preview.skipReason === 'PRIVACY_BASE_BLOCKED'
      ? CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE
      : preview?.skipReason && pausedSkipReasonLabel(preview.skipReason)
    return <EmptyState variant="text" message={reason || '일시중지 중입니다\n재개하면 이 계획대로 매매가 진행됩니다'} />
  }
  if (orders.length === 0) {
    if (preview?.marketClosedToday && preview.skipReason === 'NO_PRIVACY_BASE') return <EmptyState variant="text" message={CLOSED_NO_PRIVACY_BASE_MESSAGE} />
    if (preview?.marketClosedToday && preview.skipReason === 'PRIVACY_BASE_BLOCKED') return <EmptyState variant="text" message={CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE} />
    return <EmptyState variant="text" message={preview?.skipReason ? SKIP_REASON_LABELS[preview.skipReason] : '예정된 주문이 없습니다.'} />
  }
  if (!preview?.marketClosedToday) return <OrderRows orders={orders} />
  // 점선 테두리 = 아직 확정 전인 예상 주문. overflow-clip은 둥근 모서리를 자르되 표 헤더 sticky를 깨지 않는다
  return (
    <div data-testid="estimated-orders" className="mx-1 lg:mx-4 overflow-clip rounded-lg border border-dashed border-muted-foreground">
      <OrderRows orders={orders} />
    </div>
  )
}

// 상태별 플래그를 부모(StrategyDetail)가 계산해 내려주는 표시 전용 카드, props 리팩토링은 범위 밖
export function NextOrderCard({
  strategy,
  broker,
  preview,
  isLoadingPreview,
  isPreviewError,
  previewError,
  mode,
  canExecute,
  bannerText,
}: Props) {
  const { labelOf } = useMeta()
  const listRef = useRef<HTMLDivElement>(null)
  // PC 2단(xl)에서만 목록 영역이 스크롤 컨테이너다 — 그때만 키보드 스크롤 영역(region)으로 노출한다
  // (넘침 여부로 tabIndex를 토글하면 포커스 중 body로 빠진다)
  const isXl = useMediaQuery(XL_UP_QUERY)
  const atEnd = useScrolledToEnd(listRef)
  const placedOrders = preview?.todayOrders ?? []
  const orders = preview?.orders ?? []

  const unplacedDirections = getUnplacedDirections(mode, preview)
  const marketClosed = preview?.marketClosedToday === true
  // 부제의 거래일은 그 날짜를 말하는 본문(예상 주문·P 매매표 안내)에만 붙인다 — MARKET_CLOSED(개장일 못 찾음)·사이클 종료 등은 기존 부제
  const isEstimate = marketClosed && mode === 'preview'
    && (!preview.skipReason || preview.skipReason === 'NO_PRIVACY_BASE' || preview.skipReason === 'PRIVACY_BASE_BLOCKED')
  const subtitle = !canExecute
    ? '일시중지 중, 자동실행 되지 않음'
    : isEstimate ? estimateSubtitle(preview.tradeDate) : '매 거래일 개장 시 자동실행'

  const queryClient = useQueryClient()
  const cancelAllMutation = $api.useMutation('delete', '/api/trading-cycles/{id}/execute', {
    meta: { invalidate: false },
    onSuccess: () => invalidateApiPaths(queryClient, ['/api/trading-cycles/{id}/preview']),
  })
  const cancelOneMutation = $api.useMutation('delete', '/api/orders/{orderId}', {
    meta: { invalidates: ['/api/trading-cycles/{id}/preview'] },
  })

  function handleCancelOne(orderId: string) {
    cancelOneMutation.mutate({ params: { path: { orderId } } })
  }

  return (
    <div className="space-y-2 xl:absolute xl:inset-0 xl:flex xl:flex-col">
      {bannerText && (
        <div className="flex items-center gap-2 rounded-lg bg-warn-bg px-3.5 py-2.5 text-base font-semibold text-warn">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="whitespace-pre-line">{bannerText}</span>
        </div>
      )}
      <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm xl:min-h-0 xl:flex-1">
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <SectionTitle>다음 주문</SectionTitle>
              <p className="text-base text-muted-foreground mt-0.5">{subtitle}</p>
            </div>
            {marketClosed && <Badge tone="none" size="md" className="self-start bg-gold/15 text-gold">휴장</Badge>}
          </div>
        </div>
        <div
          ref={listRef}
          className="xl:min-h-0 xl:overflow-y-auto"
          {...(isXl && { role: 'region', 'aria-label': '다음 주문 목록', tabIndex: 0 })}
        >
          {mode === 'executed' ? (
            <ExecutedBody
              placedOrders={placedOrders}
              orders={orders}
              unplacedDirections={unplacedDirections}
              warnings={preview?.warnings ?? []}
              onCancelAll={() =>
                cancelAllMutation.mutate({ params: { path: { id: strategy.id } } }, {
                  onSuccess: (r) => {
                    if (r.failedCount === 0) {
                      toast.success(`${r.cancelledCount}건을 모두 취소했습니다`)
                    } else if (r.credentialFailedCount > 0) {
                      toast.error(`${r.cancelledCount}건 취소, ${r.failedCount}건 실패. 증권사 키가 만료·철회돼 취소할 수 없습니다. 계좌 키를 다시 등록하세요.`)
                    } else {
                      toast.warning(`${r.cancelledCount}건 취소, ${r.failedCount}건 실패. ${isMockBroker(broker) ? '잠시 후 다시 시도해주세요.' : `${broker ? labelOf('brokers', broker) : '증권사'}에서 직접 확인하세요.`}`)
                    }
                  },
                })
              }
              cancelAllPending={cancelAllMutation.isPending}
              onCancelOne={handleCancelOne}
              cancellingId={cancelOneMutation.isPending ? cancelOneMutation.variables.params.path.orderId : null}
              cancelPending={cancelOneMutation.isPending}
            />
          ) : (
            <PreviewBody
              preview={preview}
              orders={orders}
              isLoadingPreview={isLoadingPreview}
              isPreviewError={isPreviewError}
              previewError={previewError}
              canExecute={canExecute}
            />
          )}
          {/* PC 2단에서 목록이 카드 안에서 스크롤될 때 아래에 더 있음을 알린다 — -mt-12로 순 높이 0이라 scrollHeight에 영향이 없다 */}
          {isXl && !atEnd && (
            <div aria-hidden className="pointer-events-none sticky bottom-0 -mt-12 h-12 bg-gradient-to-t from-card to-transparent" />
          )}
        </div>
      </Surface>
      {preview?.ledgerCheck?.sufficient === true && preview.ledgerCheck.trimmed && (
        <p className="text-base text-muted-foreground">전략 원장에 맞춰 매수 주문을 줄여 접수합니다.</p>
      )}
    </div>
  )
}
