'use client'

import { useState } from 'react'
import { asyncFallback } from '@shared/ui/AsyncSection'
import { EmptyState } from '@shared/ui/EmptyState'
import { executedHeaderLabel } from '@domains/strategy/order/model/executedLabel'
import { skipReasonMessage, CLOSED_NO_PRIVACY_BASE_MESSAGE, CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE } from '@domains/strategy/order/model/skipReason'
import type { NextOrderPreview, OrderWarning } from '@domains/strategy/order/model/types'
import { directionUnplacedMessage, pausedSkipReasonLabel, previewErrorMsg } from './orderBannerCopy'
import { OrderList } from './OrderList'
import type { CancelOrderVars, OrderSort } from './OrderRows'
import { buttonVariants } from '@/components/ui/button-variants'
import { ConfirmDialog, type ConfirmMutation } from '@shared/ui/ConfirmDialog'
import { blockTriggerWhile } from '@shared/ui/blockTriggerWhile'
import { cn } from '@shared/lib/utils'
import { type OrderDirection } from '@shared/lib/api-schema'
import { useMeta } from '@domains/meta/providers/MetaProvider'

// 다음 주문 카드의 본문 — 실행 뒤(ExecutedBody: 낸 주문·전체 취소)와 실행 전 미리보기(PreviewBody)

/** 한 카드 안의 주문 목록 — 펼침은 목록마다 따로다 */
export type OrderListKey = 'placed' | 'unplaced' | 'pending' | 'preview'

/** 카드가 쥔 목록 상태(정렬·펼침)를 목록별로 꺼낸다 */
export type OrderListState = (key: OrderListKey) => { sort: OrderSort; expanded: boolean; onToggle: () => void }

interface ExecutedBodyProps {
  list: OrderListState
  placedOrders: NextOrderPreview['todayOrders']
  /** 접수되지 않은 방향의 계획 */
  unplacedOrders: NextOrderPreview['orders']
  /** 접수 시점(마감)이 아직 오지 않은 계획 */
  pendingOrders: NextOrderPreview['orders']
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

export function ExecutedBody({ list, placedOrders, unplacedOrders, pendingOrders, unplacedDirections, warnings, cancelAllMutation, strategyId, cancelOneMutation, cancellingId }: ExecutedBodyProps) {
  const { labelOf } = useMeta()
  return (
    <div>
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <p className="text-sm font-semibold text-info">{executedHeaderLabel(placedOrders)}</p>
        {placedOrders.length > 0 && <CancelAllButton placedOrders={placedOrders} mutation={cancelAllMutation} strategyId={strategyId} />}
      </div>
      <OrderList {...list('placed')} orders={placedOrders} cancelMutation={cancelOneMutation} cancellingId={cancellingId} />
      {unplacedDirections.length > 0 && (
        <div className="border-t border-border">
          <div className="flex flex-col gap-0.5 px-4 py-3 border-b border-border">
            {unplacedDirections.map((d) => (
              <p key={d} className="whitespace-pre-line text-sm text-warn">
                {directionUnplacedMessage(d, warnings)}
              </p>
            ))}
          </div>
          <OrderList {...list('unplaced')} orders={unplacedOrders} />
        </div>
      )}
      {pendingOrders.length > 0 && (
        <div className="border-t border-border">
          <p className="px-4 py-3 border-b border-border text-sm text-muted-foreground">{labelOf('orderTimings', 'AT_CLOSE')} 예정</p>
          <OrderList {...list('pending')} orders={pendingOrders} />
        </div>
      )}
    </div>
  )
}

interface PreviewBodyProps {
  list: OrderListState
  preview: NextOrderPreview | undefined
  orders: NextOrderPreview['orders']
  isLoadingPreview: boolean
  isPreviewError: boolean
  previewError: unknown
  canExecute: boolean
}

export function PreviewBody({ list, preview, orders, isLoadingPreview, isPreviewError, previewError, canExecute }: PreviewBodyProps) {
  const { labelOf } = useMeta()
  const fallback = asyncFallback({ isLoading: isLoadingPreview, isError: isPreviewError, error: previewError, errorMessage: previewErrorMsg(previewError), fallbackClassName: 'px-6 py-4' })
  if (fallback) return fallback
  // 미리보기는 전략 상태·휴장 무관 강제 계산이라(kista-api: preview() "휴장·상태 무관 강제 계산"),
  // 일시중지 중에도 값이 나온다 — 그대로 노출하면 오늘 배치에서 실행될 주문처럼 오해할 수 있어 숨긴다
  // 사유가 있으면 "다음 주문 시점부터 매매" 안내가 사실과 어긋난다 — 예: 사이클 종료
  if (!canExecute) {
    const reason = preview?.marketClosedToday && preview.skipReason === 'PRIVACY_BASE_BLOCKED'
      ? CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE
      : preview?.skipReason && pausedSkipReasonLabel(preview.skipReason, labelOf)
    return <EmptyState variant="text" message={reason || '일시중지 중입니다\n재개하면 다음 주문 시점부터 매매합니다'} />
  }
  if (orders.length === 0) {
    if (preview?.marketClosedToday && preview.skipReason === 'NO_PRIVACY_BASE') return <EmptyState variant="text" message={CLOSED_NO_PRIVACY_BASE_MESSAGE} />
    if (preview?.marketClosedToday && preview.skipReason === 'PRIVACY_BASE_BLOCKED') return <EmptyState variant="text" message={CLOSED_PRIVACY_BASE_BLOCKED_MESSAGE} />
    return <EmptyState variant="text" message={preview?.skipReason ? skipReasonMessage(preview.skipReason, labelOf) : '예정된 주문이 없습니다.'} />
  }
  if (!preview?.marketClosedToday) return <OrderList {...list('preview')} orders={orders} />
  // 점선 테두리 = 아직 확정 전인 예상 주문. overflow-clip은 둥근 모서리를 자르되 표 헤더 sticky를 깨지 않는다
  return (
    <div data-testid="estimated-orders" className="mx-1 lg:mx-4 overflow-clip rounded-lg border border-dashed border-muted-foreground">
      <OrderList {...list('preview')} orders={orders} />
    </div>
  )
}
