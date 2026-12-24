'use client'

import { StrategyTradesTab } from '@domains/strategy/cycle-history/StrategyTradesTab'
import { $api } from '@shared/api/client'
import type { Strategy } from '@domains/strategy/model/types'
import { nextOrderBannerText } from './orderBannerCopy'
import { useTodayMarketStatus } from './useTodayMarketStatus'
import { StrategySummary } from './StrategySummary'
import { StrategyInfoCard } from './StrategyInfoCard'
import { NextOrderCard } from './NextOrderCard'
import { StrategyLifecycleSection } from './StrategyLifecycleSection'
import { StrategyOrderHistory } from './StrategyOrderHistory'
import { useStrategyLifecycle } from './useStrategyLifecycle'

interface Props {
  accountId: string
  broker?: string
  strategy: Strategy
}

export function StrategyDetail({ accountId, broker, strategy }: Props) {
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

  const { toggle, close, leftoverOrders } = useStrategyLifecycle({ accountId, broker, strategy, hasHoldings: !!strategy.currentHoldings })

  return (
    <div className="space-y-4">
      <StrategySummary strategy={strategy} preview={preview} isLoadingPreview={isLoadingPreview} />

      {/* 두 카드는 각자 내용 높이로 둔다 — 짧은 쪽을 늘리면 빈 공간이 크다 */}
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr] xl:items-start">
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
          toggle={toggle}
          onCancelledAll={leftoverOrders.record}
          onCancelledOne={leftoverOrders.recordOne}
        />
        <StrategyInfoCard strategy={strategy} preview={preview} isLoadingPreview={isLoadingPreview} />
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

      <StrategyLifecycleSection toggle={canExecute ? toggle : undefined} close={close} broker={broker} leftoverOrders={leftoverOrders} />
    </div>
  )
}
