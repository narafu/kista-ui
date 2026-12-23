'use client'

import type { HousingBenchmarkRegion } from '@domains/stats/model/types'
import type { Currency } from '@shared/lib/api-schema'
import { cn } from '@shared/lib/utils'
import { RefreshingStatus } from '@shared/ui/RefreshingStatus'
import { SegmentedToggle } from '@shared/ui/SegmentedToggle'
import { CustomDateRange, CustomMonthRange, EtfSelect, RegionSelect, StrategySelect, type EtfOption } from './BenchmarkFilterFields'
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
  /** 전체 포트폴리오의 합산 통화 — 고를 수 없으면(개별 전략·없음, 통화 하나) null */
  currencyChoice: { options: Currency[]; value: Currency; onChange: (currency: Currency) => void } | null
  defaultTo: string
  showRefetchingStatus: boolean
}

export function BenchmarkFilterBar({ filters, strategyChoices, etfOptions, regionChoices, currencyChoice, defaultTo, showRefetchingStatus }: Props) {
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
        <div className={cn('grid grid-cols-1 items-start gap-4 sm:grid-cols-2', currencyChoice ? 'xl:grid-cols-[1fr_1fr_1fr_auto]' : 'xl:grid-cols-3')}>
          {/* 투자 범위 토글 없이 전략 드롭다운 하나로 전체/없음/개별 전략을 모두 선택한다 — ETF·아파트 공통 */}
          <StrategySelect choices={strategyChoices} value={filters.strategy} onChange={filters.setStrategy} />

          {filters.asset === 'ETF' ? (
            <EtfSelect options={etfOptions} value={filters.etfSymbol} onChange={filters.setEtfSymbol} />
          ) : (
            <RegionSelect choices={regionChoices} value={filters.regionCode} onChange={filters.setRegionCode} />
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

          {currencyChoice ? (
            <div>
              <p className="text-xs font-medium text-muted-foreground">통화</p>
              <SegmentedToggle
                aria-label="통화"
                options={currencyChoice.options.map((currency) => ({ value: currency, label: currency }))}
                value={currencyChoice.value}
                onChange={currencyChoice.onChange}
                className="mt-1"
                itemClassName="min-h-10 px-3"
              />
            </div>
          ) : null}
        </div>
        <RefreshingStatus active={showRefetchingStatus} className="mt-3 block text-right" />
      </section>
    </>
  )
}
