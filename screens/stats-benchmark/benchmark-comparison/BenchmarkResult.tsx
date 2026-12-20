'use client'

import type { BenchmarkComparisonResult } from '@domains/stats/model/types'
import type { Currency } from '@shared/lib/api-schema'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionError } from '@shared/ui/SectionError'
import { BenchmarkComparisonChart } from './BenchmarkComparisonChart'
import { BenchmarkComparisonSummary } from './BenchmarkComparisonSummary'
import { emptyMessage } from './model/benchmarkPeriods'
import { Skeleton } from '@/components/ui/skeleton'

interface Props {
  query: { isLoading: boolean; isError: boolean; data: BenchmarkComparisonResult | undefined }
  activeAsset: 'ETF' | 'HOUSING'
  investmentLabel: string
  investmentCurrency: Currency
  benchmarkCurrency: 'USD' | 'KRW'
}

export function BenchmarkResult({
  query,
  activeAsset,
  investmentLabel,
  investmentCurrency,
  benchmarkCurrency,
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
        <BenchmarkComparisonSummary
          summary={data.summary}
          investmentLabel={investmentLabel}
          investmentCurrency={investmentCurrency}
          benchmarkLabel={data.benchmark.label}
          benchmarkCurrency={benchmarkCurrency}
        />
        <BenchmarkComparisonChart
          points={data.points ?? []}
          investmentLabel={investmentLabel}
          investmentCurrency={investmentCurrency}
          benchmark={data.benchmark}
          benchmarkLabel={data.benchmark.label}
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
