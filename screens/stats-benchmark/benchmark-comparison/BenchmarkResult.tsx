'use client'

import type { HousingBenchmark, HousingBenchmarkComparison } from '@domains/stats/model/types'
import type { Currency } from '@shared/lib/api-schema'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionError } from '@shared/ui/SectionError'
import { HousingBenchmarkChart } from './HousingBenchmarkChart'
import { HousingBenchmarkSummary } from './HousingBenchmarkSummary'
import { emptyMessage } from './model/benchmarkPeriods'
import { Skeleton } from '@/components/ui/skeleton'

interface Props {
  query: { isLoading: boolean; isError: boolean; data: HousingBenchmarkComparison | undefined }
  activeAsset: 'ETF' | 'HOUSING'
  investmentLabel: string
  investmentCurrency: Currency
  benchmarkLabel: string
  benchmarkCurrency: 'USD' | 'KRW'
  fallbackBenchmark: HousingBenchmark
}

export function BenchmarkResult({
  query,
  activeAsset,
  investmentLabel,
  investmentCurrency,
  benchmarkLabel,
  benchmarkCurrency,
  fallbackBenchmark,
}: Props) {
  const data = query.data
  if (query.isLoading) return <BenchmarkLoading />
  if (query.isError && !data) {
    return (
      <div role="alert" aria-live="assertive">
        <SectionError message="벤치마크 비교를 불러오지 못했습니다." />
      </div>
    )
  }
  if (!data) return null
  if (data.summary && (data.points?.length ?? 0) > 0) {
    return (
      <>
        <HousingBenchmarkSummary
          summary={data.summary}
          investmentLabel={investmentLabel}
          investmentCurrency={investmentCurrency}
          benchmarkLabel={benchmarkLabel}
          benchmarkCurrency={benchmarkCurrency}
        />
        <HousingBenchmarkChart
          points={data.points ?? []}
          investmentLabel={investmentLabel}
          investmentCurrency={investmentCurrency}
          benchmark={data.benchmark ?? fallbackBenchmark}
          benchmarkLabel={benchmarkLabel}
          benchmarkCurrency={benchmarkCurrency}
        />
      </>
    )
  }
  return <EmptyState message={emptyMessage(data.emptyReason, activeAsset === 'ETF')} />
}

function BenchmarkLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-4"
      aria-label="벤치마크 비교 불러오는 중"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Skeleton className="col-span-2 h-28 sm:col-span-1" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton data-testid="housing-benchmark-chart-skeleton" className="min-h-[240px] sm:min-h-[300px]" />
    </div>
  )
}
