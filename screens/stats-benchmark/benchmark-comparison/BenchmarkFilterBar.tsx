'use client'

import type { HousingBenchmarkRegion } from '@domains/stats/model/types'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { BenchmarkAssetSelect, CustomDateRange, CustomMonthRange, StrategySelect, type EtfOption } from './BenchmarkFilterFields'
import type { BenchmarkAsset, BenchmarkFilters } from './model/useBenchmarkFilters'
import type { StrategyChoices } from './model/useBenchmarkStrategyOptions'

const ASSET_OPTIONS: { value: BenchmarkAsset; label: string }[] = [
  { value: 'ETF', label: 'ETF' },
  { value: 'HOUSING', label: '아파트' },
]

interface Props {
  filters: BenchmarkFilters
  strategyChoices: StrategyChoices
  etfOptions: EtfOption[]
  regionChoices: { regions: HousingBenchmarkRegion[]; status: { isLoading: boolean; isError: boolean } }
  defaultTo: string
  showRefetchingStatus: boolean
}

export function BenchmarkFilterBar({ filters, strategyChoices, etfOptions, regionChoices, defaultTo, showRefetchingStatus }: Props) {
  const isCustom = filters.period === 'CUSTOM'
  return (
    <>
      <SegmentedToggle
        aria-label="벤치마크 자산 유형"
        options={ASSET_OPTIONS}
        value={filters.asset}
        onChange={filters.setAsset}
        className="grid w-full grid-cols-2 sm:w-[240px]"
        itemClassName="min-h-10 px-4 text-sm"
      />

      <section aria-label="벤치마크 비교 필터" className="border-b border-border pb-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:items-end">
          {/* 투자 범위 토글 없이 전략 드롭다운 하나로 전체/없음/개별 전략을 모두 선택한다 — ETF·아파트 공통 */}
          <StrategySelect choices={strategyChoices} value={filters.strategy} onChange={filters.setStrategy} />

          {filters.asset === 'ETF' ? (
            <BenchmarkAssetSelect.Etf options={etfOptions} value={filters.etfSymbol} onChange={filters.setEtfSymbol} />
          ) : (
            <BenchmarkAssetSelect.Region choices={regionChoices} value={filters.regionCode} onChange={filters.setRegionCode} />
          )}

          <div>
            <p className="text-xs font-medium text-muted-foreground">비교 기간</p>
            <SegmentedToggle
              aria-label="비교 기간"
              options={filters.periodOptions}
              value={filters.period}
              onChange={filters.setPeriod}
              className="mt-1 grid w-full grid-cols-5"
              itemClassName="min-h-10 whitespace-nowrap px-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            {isCustom && filters.asset === 'ETF' ? (
              <CustomDateRange range={filters.custom} onChange={filters.setCustom} defaultTo={defaultTo} />
            ) : isCustom ? (
              <CustomMonthRange range={filters.custom} onChange={filters.setCustom} defaultTo={defaultTo} />
            ) : null}
          </div>
        </div>
        <RefreshingStatus active={showRefetchingStatus} className="mt-3 block text-right" />
      </section>
    </>
  )
}
