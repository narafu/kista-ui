import type { HousingBenchmark, HousingBenchmarkComparison } from '@domains/stats/model/types'
import type { BenchmarkSelection } from './useBenchmarkFilters'

export function resolveBenchmarkLabel(
  selection: BenchmarkSelection,
  data: HousingBenchmarkComparison | undefined,
  selectedRegionName: string,
) {
  // ETF는 서버 label이 티커만이다(예: "QLD")
  return data?.benchmark?.label ?? (selection.type === 'ETF' ? selection.symbol : `${selectedRegionName} 아파트 매매가격지수`)
}

export function buildFallbackBenchmark(
  selection: BenchmarkSelection,
  selectedRegionName: string,
  label: string,
): HousingBenchmark {
  return selection.type === 'HOUSING'
    ? {
        assetType: 'HOUSING',
        regionCode: selection.regionCode,
        regionName: selectedRegionName,
        symbol: null,
        label,
        sourceUpdatedDate: null,
      }
    : {
        assetType: 'ETF',
        regionCode: null,
        regionName: null,
        symbol: selection.symbol,
        label,
        sourceUpdatedDate: null,
      }
}

export function resolveInvestmentLabel(data: HousingBenchmarkComparison | undefined, strategyTypeLabel: (type: string) => string) {
  if (data?.scope !== 'STRATEGY') return '전체 포트폴리오'
  return data.strategy?.type && data.strategy.ticker
    ? `${strategyTypeLabel(data.strategy.type)} · ${data.strategy.ticker}`
    : '개별 전략'
}
