'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { Badge } from '@shared/ui/Badge'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { EmptyState } from '@shared/ui/EmptyState'
import type { Strategy } from '@domains/strategy/model/types'
import { hasWarning } from '@domains/strategy/order/model/warnings'
import { executedHeaderLabel } from '@domains/strategy/order/model/executedLabel'
import { SKIP_REASON_LABELS, CLOSED_NO_PRIVACY_BASE_MESSAGE, CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE } from '@domains/strategy/order/model/skipReason'
import type { NextOrderPreview, OrderWarning } from '@domains/strategy/order/model/types'
import { directionUnplacedMessage, estimateSubtitle, pausedSkipReasonLabel, previewErrorMsg } from './orderBannerCopy'
import { OrderRows, SORT_OPTIONS, type CancelOrderVars, type OrderSort, type SortKey } from './OrderRows'
import { MobileSortControl } from '@shared/ui/MobileSortControl'
import { useTableSort } from '@shared/lib/hooks/use-table-sort'
import { buttonVariants } from '@/components/ui/button-variants'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { cn } from '@shared/lib/utils'
import { isMockBroker, type OrderDirection } from '@shared/lib/api-schema'
import { useMeta } from '@domains/meta/providers/MetaProvider'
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
  sort: OrderSort
  placedOrders: NextOrderPreview['todayOrders']
  orders: NextOrderPreview['orders']
  unplacedDirections: OrderDirection[]
  warnings: OrderWarning[]
  cancelAllMutation: ConfirmMutation<CancelAllVars>
  strategyId: string
  cancelOneMutation: ConfirmMutation<CancelOrderVars>
  cancellingId: string | null | undefined
}

type CancelAllVars = { params: { path: { id: string } } }

// 모바일은 손가락으로 누르므로 40px
const CANCEL_ALL_TRIGGER_CLASS = cn(buttonVariants({ variant: 'destructive', size: 'sm' }), 'max-lg:px-3.5 max-lg:text-sm')

// "매수 2건·매도 1건"처럼 방향별 건수 — 확인 다이얼로그에서 무엇을 취소하는지 보인다
function directionCounts(orders: NextOrderPreview['todayOrders'], labelOf: (group: 'orderDirections', code: string) => string) {
  const counts = new Map<string, number>()
  for (const o of orders) counts.set(o.direction, (counts.get(o.direction) ?? 0) + 1)
  return [...counts].map(([d, n]) => `${labelOf('orderDirections', d)} ${n}건`).join('·')
}

function CancelAllButton({ placedOrders, mutation, strategyId }: { placedOrders: NextOrderPreview['todayOrders']; mutation: ConfirmMutation<CancelAllVars>; strategyId: string }) {
  const { labelOf } = useMeta()
  const [open, setOpen] = useState(false)
  const pending = mutation.isPending
  return (
    <ConfirmDialog
      // disabled로 바꾸면 확인 후 포커스가 body로 빠져 트리거로 복귀하지 못한다
      trigger={
        <button type="button" aria-disabled={pending} onClick={blockTriggerWhile(pending)} className={CANCEL_ALL_TRIGGER_CLASS}>
          {pending ? '취소 중…' : '전체 취소'}
        </button>
      }
      open={open}
      onOpenChange={setOpen}
      title="오늘 접수한 주문을 모두 취소하시겠습니까?"
      // 아직 증권사에 나가지 않은 주문(PLANNED)은 서버 기록만 지우므로 "증권사에서"라고 쓰지 않는다
      description={`${directionCounts(placedOrders, labelOf)} 주문을 취소합니다. 체결된 주문은 취소되지 않습니다.`}
      confirmLabel="모두 취소"
      pendingLabel="취소 중…"
      cancelLabel="닫기"
      mutation={mutation}
      variables={{ params: { path: { id: strategyId } } }}
    />
  )
}

function ExecutedBody({ sort, placedOrders, orders, unplacedDirections, warnings, cancelAllMutation, strategyId, cancelOneMutation, cancellingId }: ExecutedBodyProps) {
  const { labelOf } = useMeta()
  // 마감 접수가 아직 없으면 AT_CLOSE 계획은 접수 시점 전이다(예: INFINITE 개장 매도 선접수 후 마감 배치 대상 BUY) —
  // 서버 미접수 판정(OrderPreviewWarning)의 closePlaced와 같은 기준. 미접수 방향은 위 미접수 목록이 이미 보여주므로 뺀다
  const closePlaced = placedOrders.some((o) => o.timing === 'AT_CLOSE')
  const pendingOrders = closePlaced ? [] : orders.filter((o) => o.timing === 'AT_CLOSE' && !unplacedDirections.some((d) => d === o.direction))
  return (
    <div>
      <div className="flex items-center justify-between px-6 py-3 border-b border-border">
        <p className="text-sm font-semibold text-info">{executedHeaderLabel(placedOrders)}</p>
        {placedOrders.length > 0 && <CancelAllButton placedOrders={placedOrders} mutation={cancelAllMutation} strategyId={strategyId} />}
      </div>
      <OrderRows sort={sort} orders={placedOrders} cancelMutation={cancelOneMutation} cancellingId={cancellingId} />
      {unplacedDirections.length > 0 && (
        <div className="border-t border-border">
          <div className="flex flex-col gap-0.5 px-6 py-3 border-b border-border">
            {unplacedDirections.map((d) => (
              <p key={d} className="whitespace-pre-line text-sm text-warn">
                {directionUnplacedMessage(d, warnings)}
              </p>
            ))}
          </div>
          <OrderRows sort={sort} orders={orders.filter((o) => unplacedDirections.some((d) => d === o.direction))} />
        </div>
      )}
      {pendingOrders.length > 0 && (
        <div className="border-t border-border">
          <p className="px-6 py-3 border-b border-border text-sm text-muted-foreground">{labelOf('orderTimings', 'AT_CLOSE')} 예정</p>
          <OrderRows sort={sort} orders={pendingOrders} />
        </div>
      )}
    </div>
  )
}

interface PreviewBodyProps {
  sort: OrderSort
  preview: NextOrderPreview | undefined
  orders: NextOrderPreview['orders']
  isLoadingPreview: boolean
  isPreviewError: boolean
  previewError: unknown
  canExecute: boolean
}

function PreviewBody({ sort, preview, orders, isLoadingPreview, isPreviewError, previewError, canExecute }: PreviewBodyProps) {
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
  if (!preview?.marketClosedToday) return <OrderRows sort={sort} orders={orders} />
  // 점선 테두리 = 아직 확정 전인 예상 주문. overflow-clip은 둥근 모서리를 자르되 표 헤더 sticky를 깨지 않는다
  return (
    <div data-testid="estimated-orders" className="mx-1 lg:mx-4 overflow-clip rounded-lg border border-dashed border-muted-foreground">
      <OrderRows sort={sort} orders={orders} />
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
  const sort = useTableSort<SortKey>('default')
  // 두 건 이하는 한눈에 보여 정렬할 이유가 없다. 미리보기는 일시중지·로딩·실패 때 목록 대신 안내가 나온다
  const showsPreviewRows = canExecute && !isLoadingPreview && !isPreviewError
  const sortable = mode === 'executed' ? Math.max(placedOrders.length, orders.length) > 2 : showsPreviewRows && orders.length > 2
  // 전체 취소가 성공해 미리보기에서 취소할 주문이 사라지면 "전체 취소" 버튼이 언마운트돼 포커스가 body로 빠진다 — 카드 제목으로 옮긴다
  const titleRef = useRef<HTMLHeadingElement>(null)
  const focusTitleAfterCancelAll = useRef(false)
  const showsCancelAll = mode === 'executed' && placedOrders.length > 0
  useEffect(() => {
    if (showsCancelAll || !focusTitleAfterCancelAll.current) return
    focusTitleAfterCancelAll.current = false
    // 버튼이 사라져 body로 빠졌거나 닫히는 다이얼로그에 남은 경우만 옮긴다 — 사용자가 그새 다른 곳으로 옮겼으면 건드리지 않는다
    const active = document.activeElement
    if (active === null || active === document.body || active.closest('[role="alertdialog"]')) titleRef.current?.focus()
  }, [showsCancelAll])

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
    // 재조회는 기다리지 않는다 — 기다리면 다시 받은 미리보기에서 취소할 주문이 사라질 때 열린 다이얼로그가 버튼째 언마운트된다.
    // 결과를 알리면 ConfirmDialog가 먼저 닫고, 미리보기는 그 뒤에 바뀐다
    onSuccess: (r) => {
      // 일부가 실패하면 주문이 남아 버튼도 남는다 — 그때 표시를 남기면 나중에 개별 취소로 목록이 비었을 때 엉뚱하게 포커스를 옮긴다
      focusTitleAfterCancelAll.current = r.failedCount === 0
      void invalidateApiPaths(queryClient, ['/api/trading-cycles/{id}/preview'])
      if (r.failedCount === 0) {
        toast.success(`${r.cancelledCount}건을 모두 취소했습니다`)
      } else if (r.credentialFailedCount > 0) {
        toast.error(`${r.cancelledCount}건 취소, ${r.failedCount}건 실패. 증권사 키가 만료·철회돼 취소할 수 없습니다. 계좌 키를 다시 등록하세요.`)
      } else {
        toast.warning(`${r.cancelledCount}건 취소, ${r.failedCount}건 실패. ${isMockBroker(broker) ? '잠시 후 다시 시도해주세요.' : `${broker ? labelOf('brokers', broker) : '증권사'}에서 직접 확인하세요.`}`)
      }
    },
  })
  const cancelOneMutation = $api.useMutation('delete', '/api/orders/{orderId}', {
    meta: { invalidates: ['/api/trading-cycles/{id}/preview'] },
  })

  return (
    // PC에서 주문이 아주 많을 때만 카드 안에서 스크롤한다(높이는 내용만큼)
    <div className="space-y-2 xl:flex xl:max-h-[44rem] xl:flex-col">
      {bannerText && (
        // 경고가 여럿이면 줄마다 아이콘을 둬 어느 문장의 경고인지 묶음이 보이게 한다. 아이콘은 첫 줄 높이에 맞춘다
        <div className="space-y-1.5 rounded-lg bg-warn-bg px-3.5 py-2.5 text-base font-semibold text-warn break-keep">
          {bannerText.split('\n').filter(Boolean).map((line, i) => (
            <p key={i} className="flex items-start gap-2">
              <AlertTriangle aria-hidden className="size-4 shrink-0 mt-[0.2em]" />
              <span>{line}</span>
            </p>
          ))}
        </div>
      )}
      <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm xl:min-h-0 xl:flex-1">
        <div className="px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {/* 전체 취소 뒤 포커스를 받는 제목이라 SectionTitle 대신 손수 둔다(ui.md 구역 제목 예외) */}
              <h2 ref={titleRef} tabIndex={-1} className="text-base font-medium leading-snug outline-none lg:text-lg">다음 주문</h2>
              {marketClosed && <Badge tone="none" size="md" className="bg-gold/15 text-gold">휴장</Badge>}
            </div>
            {/* 목록 위에 따로 두면 정렬만 한 줄을 차지한다 — 전략 유형 비교 카드처럼 제목 오른쪽에 둔다 */}
            {sortable && <MobileSortControl options={SORT_OPTIONS} activeKey={sort.sortKey} direction={sort.sortDirection} onSort={sort.handleSort} />}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
          {/* 카드 밖에 두면 PC 2단에서 카드 아래로 떨어져 어느 주문 이야기인지 끊긴다 */}
          {preview?.ledgerCheck?.sufficient === true && preview.ledgerCheck.trimmed && (
            <p className="mt-2 text-sm text-muted-foreground">전략 원장에 맞춰 매수 주문을 줄여 접수합니다.</p>
          )}
        </div>
        <div
          ref={listRef}
          className="xl:min-h-0 xl:overflow-y-auto"
          {...(isXl && { role: 'region', 'aria-label': '다음 주문 목록', tabIndex: 0 })}
        >
          {mode === 'executed' ? (
            <ExecutedBody
              sort={sort}
              placedOrders={placedOrders}
              orders={orders}
              unplacedDirections={unplacedDirections}
              warnings={preview?.warnings ?? []}
              cancelAllMutation={cancelAllMutation}
              strategyId={strategy.id}
              cancelOneMutation={cancelOneMutation}
              cancellingId={cancelOneMutation.isPending ? cancelOneMutation.variables.params.path.orderId : null}
            />
          ) : (
            <PreviewBody
              sort={sort}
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
    </div>
  )
}
