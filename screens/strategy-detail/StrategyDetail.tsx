'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { StrategyTradesTab } from '@domains/strategy/cycle-history/StrategyTradesTab'
import { useManageStrategyMutations } from '@domains/strategy/manage-strategy/useManageStrategyMutations'
import { $api } from '@shared/api/client'
import type { Strategy } from '@domains/strategy/model/types'
import { nextOrderBannerText } from './orderBannerCopy'
import { useTodayMarketStatus } from './useTodayMarketStatus'
import { StrategyMetaSection } from './StrategyMetaSection'
import { NextOrderCard } from './NextOrderCard'
import { CloseStrategyDialog } from './CloseStrategyDialog'
import { StrategyToggleButton } from './StrategyToggleButton'
import { StrategyLifecycleSection } from './StrategyLifecycleSection'
import { StrategyOrderHistory } from './StrategyOrderHistory'

interface Props {
  accountId: string
  broker?: string
  strategy: Strategy
}

export function StrategyDetail({ accountId, broker, strategy }: Props) {
  const { push } = useRouter()
  const [closeOpen, setCloseOpen] = useState(false)

  const { data: preview, isLoading: isLoadingPreview, isError, error: previewError } = $api.useQuery('get', '/api/trading-cycles/{id}/preview', { params: { path: { id: strategy.id } } })
  // 재조회 실패는 이미 받은 미리보기를 덮지 않는다 — 데이터가 없을 때만 오류로 본다
  const isPreviewError = isError && !preview

  const placedOrders = preview?.todayOrders ?? []
  const mode: 'preview' | 'executed' = placedOrders.length > 0 ? 'executed' : 'preview'

  const { marketStatusMessage, isConfirmedHoliday } = useTodayMarketStatus()
  const canExecute = strategy.status === 'ACTIVE'
  // 로딩 중에는 구서버인지 알 수 없어 클라 휴장 배너를 띄우지 않는다
  const bannerText = isLoadingPreview
    ? null
    : nextOrderBannerText(canExecute, mode, isConfirmedHoliday, marketStatusMessage, preview?.warnings ?? [], preview?.marketClosedToday)

  const { pause, resume, remove, archive, isPausing, isResuming, isDeleting, isArchiving } = useManageStrategyMutations({
    onDeleted: () => push(`/accounts/${accountId}`),
    onArchived: () => push(`/accounts/${accountId}`),
  })
  const toggleLoading = isPausing || isResuming
  const loading = toggleLoading || isDeleting || isArchiving

  const toggleLabel = toggleLoading ? '처리 중…' : strategy.status === 'ACTIVE' ? '일시중지' : '재개'

  return (
    <div className="space-y-4">
      {/* PC: 전략 정보 / 다음 주문 2단 — 두 카드는 각자 내용 높이(짧은 다음 주문을 왼쪽 높이까지 늘리면 빈 공간이 크다).
          모바일은 다음 주문(예수금 부족 경고 포함)을 설정 타일보다 먼저 둔다 — 타일 뒤에 두면 두 화면쯤 밀린다.
          그래서 DOM(읽기·탭 순서)도 다음 주문이 먼저다. PC만 xl:order로 전략 정보를 왼쪽에 두므로
          PC에서는 화면 순서(왼쪽→오른쪽)와 탭 순서(다음 주문→전략 정보)가 다르다 */}
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-2 xl:items-start">
        <div className="xl:order-2">
          <NextOrderCard
            strategy={strategy}
            broker={broker}
            preview={preview}
            isLoadingPreview={isLoadingPreview}
            isPreviewError={isPreviewError}
            previewError={previewError}
            mode={mode}
            canExecute={canExecute}
            bannerText={bannerText}
          />
        </div>

        <div className="space-y-4 xl:order-1">
          <StrategyMetaSection
            strategy={strategy}
            preview={preview}
            isLoadingPreview={isLoadingPreview}
            isPreviewError={isPreviewError}
          />
        </div>
      </div>

      <div className="space-y-4 xl:grid xl:grid-cols-2 xl:items-start xl:gap-4 xl:space-y-0">
        {/* 모바일은 주문 내역이 먼저, PC 2단은 잔고 이력이 왼쪽 */}
        <div className="xl:order-2">
          <StrategyOrderHistory strategyId={strategy.id} />
        </div>

        <div className="xl:order-1">
          <StrategyTradesTab strategyId={strategy.id} />
        </div>
      </div>

      <StrategyLifecycleSection>
        <StrategyToggleButton
          strategy={strategy}
          blocked={loading}
          label={toggleLabel}
          pause={{ isPending: isPausing, mutate: pause }}
          resume={{ isPending: isResuming, mutate: resume }}
        />

        <CloseStrategyDialog
          open={closeOpen}
          onOpenChange={setCloseOpen}
          ticker={strategy.ticker}
          broker={broker}
          hasHoldings={!!strategy.currentHoldings}
          onArchive={() => archive(strategy)}
          onDelete={() => remove(strategy)}
          disabled={loading}
          isArchiving={isArchiving}
          isDeleting={isDeleting}
        />
      </StrategyLifecycleSection>
    </div>
  )
}
