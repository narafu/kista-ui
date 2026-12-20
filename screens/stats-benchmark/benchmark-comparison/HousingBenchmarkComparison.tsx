'use client'

import { useMemo } from 'react'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { $api } from '@shared/api/client'
import { useHousingBenchmarkQuery } from '@domains/stats/hooks/useStatsQueries'
import { useStatsCurrency } from '@domains/stats/hooks/useStatsCurrency'
import { DEFAULT_HOUSING_REGION_NAME } from '@domains/stats/lib/housingRegionDefaults'
import { CurrencyToggle } from '@shared/ui/CurrencyToggle'
import { toCurrency } from '@shared/lib/api-schema'
import { HousingQuintileTrend } from '@screens/stats-benchmark/housing-quintile-trend/HousingQuintileTrend'
import { BenchmarkFilterBar } from './BenchmarkFilterBar'
import { BenchmarkResult } from './BenchmarkResult'
import { EtfPriceChart } from './EtfPriceChart'
import { HousingBenchmarkInfo } from './HousingBenchmarkInfo'
import { HousingPriceIndexChart } from './HousingPriceIndexChart'
import { getEtfBenchmarkContent } from './housingBenchmarkContent'
import { resolveInvestmentLabel } from './model/benchmarkView'
import { useBenchmarkFilters } from './model/useBenchmarkFilters'
import { useBenchmarkStrategyOptions } from './model/useBenchmarkStrategyOptions'

interface Props {
  enabled: boolean
  defaultTo: string
}

export function HousingBenchmarkComparison({ enabled, defaultTo }: Props) {
  const { labelOf } = useMeta()
  const { etfSymbols, defaultEtfSymbol, etfBenchmarks } = useEtfBenchmarkOptions()
  // 전략 드롭다운은 두 자산 탭 모두 항상 노출되므로 조건 없이 로드한다
  const strategyChoices = useBenchmarkStrategyOptions(enabled)
  const filters = useBenchmarkFilters(defaultTo, { symbols: etfSymbols, defaultSymbol: defaultEtfSymbol }, strategyChoices.knownIds)
  const { asset, periodQuery } = filters

  const regionsQuery = $api.useQuery('get', '/api/stats/housing-benchmark/regions', undefined, { enabled })
  const regions = regionsQuery.data?.regions ?? []
  const selectedRegionName = regions.find((region) => region.code === filters.regionCode)?.name
    ?? DEFAULT_HOUSING_REGION_NAME

  const compares = filters.strategy.kind !== 'NONE'
  // 합산 통화는 전체 포트폴리오에만 적용된다 — 개별 전략은 서버가 그 전략 계좌 통화를 쓴다
  const { currency, options: currencyOptions, setCurrency } = useStatsCurrency()
  const isPortfolio = filters.comparisonQuery.scope === 'PORTFOLIO'
  const comparisonQuery = isPortfolio ? { ...filters.comparisonQuery, currency } : filters.comparisonQuery
  const query = useHousingBenchmarkQuery(comparisonQuery, enabled && compares)
  // '없음'에서는 요청을 멈춰도 같은 키의 캐시(직전 '전체' 응답)가 남아 있어 그 값을 쓰지 않는다
  const data = compares ? query.data : undefined
  // 투자 통화는 STRATEGY면 전략 계좌 통화(USD·KRW), 전체 포트폴리오면 요청한 합산 통화 — 서버 quality가 SSOT
  const investmentCurrency = toCurrency(data?.quality.investmentCurrency) ?? 'USD'
  const benchmarkCurrency: 'USD' | 'KRW' = data?.quality.benchmarkCurrency === 'USD' ? 'USD' : 'KRW'
  const investmentLabel = resolveInvestmentLabel(data, (type) => labelOf('strategyTypes', type))
  // ETF 안내 박스는 지금 고른 심볼의 응답일 때만 서버 안내·갱신일을 쓴다(심볼을 바꾼 직후 이전 응답 제외)
  const etfData = data?.benchmark.symbol === filters.etfSymbol ? data : undefined

  return (
    <div className="flex flex-col gap-4">
      {compares && isPortfolio ? <CurrencyToggle options={currencyOptions} value={currency} onChange={setCurrency} /> : null}
      <BenchmarkFilterBar
        filters={filters}
        strategyChoices={strategyChoices}
        etfOptions={etfBenchmarks}
        regionChoices={{ regions, status: { isLoading: regionsQuery.isLoading, isError: regionsQuery.isError } }}
        defaultTo={defaultTo}
        showRefetchingStatus={query.isFetching && query.isPlaceholderData}
      />

      {compares ? (
        <BenchmarkResult
          query={{ isLoading: query.isLoading, isError: query.isError, data }}
          activeAsset={asset}
          investmentLabel={investmentLabel}
          investmentCurrency={investmentCurrency}
          benchmarkCurrency={benchmarkCurrency}
        />
      ) : asset === 'HOUSING' ? (
        <HousingPriceIndexChart
          enabled={enabled}
          period={periodQuery}
          regionCode={filters.regionCode}
          regionLabel={selectedRegionName}
        />
      ) : (
        <EtfPriceChart enabled={enabled} period={periodQuery} symbol={filters.etfSymbol} />
      )}

      {/* ETF 탭에서만 표시되는 위험 안내 — 부동산(서울 분위) 안내는 아래 아파트 탭의 "가격 추이" 비교지역 선택과 연동된 안내로 이동 */}
      {asset === 'ETF' ? (
        <HousingBenchmarkInfo
          symbol={filters.etfSymbol}
          notice={etfData?.quality.notice}
          sourceUpdatedDate={etfData?.benchmark.sourceUpdatedDate ?? undefined}
        />
      ) : null}

      {/* 아파트 비교의 통화·조사일 기준 안내 — 문구는 서버가 투자 통화별로 만든다 — ETF는 위 안내 섹션이 같은 notice를 보여준다 */}
      {asset === 'HOUSING' && data?.benchmark.assetType === 'HOUSING' ? (
        <p className="text-xs leading-5 text-muted-foreground">{data.quality.notice}</p>
      ) : null}

      {/* 아파트 탭에서만 표시 — 5분위 원본 시계열은 screens/stats-benchmark/housing-quintile-trend가 담당 */}
      {asset === 'HOUSING' ? <HousingQuintileTrend enabled={enabled} period={periodQuery} /> : null}
    </div>
  )
}

// ETF 비교 자산 허용값·기본값은 관리자 운영 설정 — meta.benchmarkEtf가 SSOT
function useEtfBenchmarkOptions() {
  const { allowedValues, defaultValue } = useMeta().meta.benchmarkEtf
  const etfSymbols = useMemo(() => Array.from(new Set(allowedValues)), [allowedValues])
  const defaultEtfSymbol = etfSymbols.includes(defaultValue) ? defaultValue : (etfSymbols[0] ?? defaultValue)
  const etfBenchmarks = useMemo(() => etfSymbols.map(getEtfBenchmarkContent), [etfSymbols])
  return { etfSymbols, defaultEtfSymbol, etfBenchmarks }
}
