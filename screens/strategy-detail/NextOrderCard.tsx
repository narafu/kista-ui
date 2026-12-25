'use client'

import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { Surface } from '@shared/ui/Surface'
import { Badge } from '@shared/ui/Badge'
import { $api } from '@shared/api/client'
import { invalidateApiPaths } from '@shared/api/cachePolicy'
import type { Strategy } from '@domains/strategy/model/types'
import { hasWarning } from '@domains/strategy/order/model/warnings'
import type { NextOrderPreview } from '@domains/strategy/order/model/types'
import { estimateSubtitle } from './orderBannerCopy'
import { SORT_OPTIONS, type SortKey } from './OrderRows'
import { MobileSortControl } from '@shared/ui/MobileSortControl'
import { useTableSort } from '@shared/lib/hooks/use-table-sort'
import { isMockBroker, type OrderDirection } from '@shared/lib/api-schema'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { XL_UP_QUERY } from '@shared/lib/breakpoints'
import { useMediaQuery } from '@shared/lib/hooks/use-media-query'
import { useScrolledToEnd } from '@shared/lib/hooks/use-scrolled-to-end'
import { ExecutedBody, PreviewBody, type OrderListKey, type OrderListState } from './NextOrderBodies'
import { focusIfLost } from './focusIfLost'
import { isFoldable } from './orderFolding'
import { StrategyToggleButton, type StrategyToggleProps } from './StrategyToggleButton'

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
  /** 일시중지 안내 바로 아래에 두는 재개 버튼 */
  toggle: StrategyToggleProps
  /** 이 카드에서 취소한 결과 — 일시중지 뒤 남은 주문 안내의 건수를 맞춘다 */
  onCancelledAll?: (result: { failedCount: number; credentialFailedCount: number }) => void
  onCancelledOne?: () => void
}

// executed 모드에서만 의미 있음: preview 모드는 "아직 시도 안 함"과 "전량 거절"을 구분할 수 없다
function getUnplacedDirections(mode: 'preview' | 'executed', preview: NextOrderPreview | undefined): OrderDirection[] {
  if (mode !== 'executed') return []
  return [...(hasWarning(preview, 'BUY_UNPLACED') ? (['BUY'] as const) : []), ...(hasWarning(preview, 'SELL_UNPLACED') ? (['SELL'] as const) : [])]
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
  toggle,
  onCancelledAll,
  onCancelledOne,
}: Props) {
  const { labelOf } = useMeta()
  const listRef = useRef<HTMLDivElement>(null)
  // PC 2단(xl)에서만 목록 영역이 스크롤 컨테이너다 — 그때만 키보드 스크롤 영역(region)으로 노출한다
  // (넘침 여부로 tabIndex를 토글하면 포커스 중 body로 빠진다)
  const isXl = useMediaQuery(XL_UP_QUERY)
  const atEnd = useScrolledToEnd(listRef)
  const placedOrders = preview?.todayOrders ?? []
  // 일시중지 중에는 계획이 나가지 않는다 — 취소되지 않고 남은 접수 주문만 보이고 미접수·접수 예정 목록은 숨긴다
  const orders = canExecute ? (preview?.orders ?? []) : []
  const sort = useTableSort<SortKey>('default')
  const [expandedLists, setExpandedLists] = useState<readonly OrderListKey[]>([])
  const list: OrderListState = (key) => ({
    sort,
    expanded: expandedLists.includes(key),
    onToggle: () => setExpandedLists((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key])),
  })
  const unplacedDirections = canExecute ? getUnplacedDirections(mode, preview) : []
  const isUnplaced = (o: { direction: string }) => unplacedDirections.some((d) => d === o.direction)
  const unplacedOrders = orders.filter(isUnplaced)
  // 마감 접수가 아직 없으면 AT_CLOSE 계획은 접수 시점 전이다(예: INFINITE 개장 매도 선접수 후 마감 배치 대상 BUY) —
  // 서버 미접수 판정(OrderPreviewWarning)의 closePlaced와 같은 기준. 미접수 방향은 미접수 목록이 이미 보여주므로 뺀다
  const closePlaced = placedOrders.some((o) => o.timing === 'AT_CLOSE')
  const pendingOrders = closePlaced ? [] : orders.filter((o) => o.timing === 'AT_CLOSE' && !isUnplaced(o))
  const shownLists = Object.entries(mode === 'executed' ? { placed: placedOrders, unplaced: unplacedOrders, pending: pendingOrders } : { preview: orders })
  // 두 건 이하는 한눈에 보여 정렬할 이유가 없고, 접힌 묶음은 현재가에 가까운 순서로 고정이다. 미리보기는 일시중지·로딩·실패 때 목록 대신 안내가 나온다
  const showsPreviewRows = canExecute && !isLoadingPreview && !isPreviewError
  const sortable = (mode === 'executed' || showsPreviewRows)
    && shownLists.some(([key, l]) => l.length > 2 && (!isFoldable(l) || expandedLists.some((k) => k === key)))
  // 전체 취소가 성공해 미리보기에서 취소할 주문이 사라지면 "전체 취소" 버튼이 언마운트돼 포커스가 body로 빠진다 — 카드 제목으로 옮긴다
  const titleRef = useRef<HTMLHeadingElement>(null)
  const focusTitleAfterCancelAll = useRef(false)
  const showsCancelAll = mode === 'executed' && placedOrders.length > 0
  useEffect(() => {
    if (showsCancelAll || !focusTitleAfterCancelAll.current) return
    focusTitleAfterCancelAll.current = false
    focusIfLost(titleRef.current)
  }, [showsCancelAll])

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
      onCancelledAll?.(r)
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
    onSuccess: () => onCancelledOne?.(),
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
          {canExecute && preview?.ledgerCheck?.sufficient === true && preview.ledgerCheck.trimmed && (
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
              list={list}
              placedOrders={placedOrders}
              unplacedOrders={unplacedOrders}
              pendingOrders={pendingOrders}
              unplacedDirections={unplacedDirections}
              warnings={preview?.warnings ?? []}
              cancelAllMutation={cancelAllMutation}
              strategyId={strategy.id}
              cancelOneMutation={cancelOneMutation}
              cancellingId={cancelOneMutation.isPending ? cancelOneMutation.variables.params.path.orderId : null}
            />
          ) : (
            <PreviewBody
              list={list}
              preview={preview}
              orders={orders}
              isLoadingPreview={isLoadingPreview}
              isPreviewError={isPreviewError}
              previewError={previewError}
              canExecute={canExecute}
            />
          )}
          {!canExecute && <div className="flex justify-center px-4 pb-4"><StrategyToggleButton {...toggle} fallbackFocusRef={titleRef} /></div>}
          {/* PC 2단에서 목록이 카드 안에서 스크롤될 때 아래에 더 있음을 알린다 — -mt-12로 순 높이 0이라 scrollHeight에 영향이 없다 */}
          {isXl && !atEnd && (
            <div aria-hidden className="pointer-events-none sticky bottom-0 -mt-12 h-12 bg-gradient-to-t from-card to-transparent" />
          )}
        </div>
      </Surface>
    </div>
  )
}
