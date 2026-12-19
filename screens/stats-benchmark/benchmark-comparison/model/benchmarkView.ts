import type { HousingBenchmark, HousingBenchmarkComparison } from '@domains/stats/model/types'
import type { BenchmarkSelection } from './useBenchmarkFilters'

export function resolveBenchmarkLabel(
  selection: BenchmarkSelection,
  data: HousingBenchmarkComparison | undefined,
  selectedRegionName: string,
) {
  // ETF는 티커만 보인다 — 서버 label은 "QLD (ProShares Ultra QQQ (2x 레버리지))"처럼 정식 명칭을 붙여 온다
  if (selection.type === 'ETF') return data?.benchmark?.symbol ?? selection.symbol
  return data?.benchmark?.label ?? `${selectedRegionName} 아파트 매매가격지수`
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
