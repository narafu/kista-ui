'use client'

import type { BenchmarkComparisonResult, BenchmarkEmptyReason } from '@domains/stats/model/types'
import { useMeta } from '@domains/meta/providers/MetaProvider'
import { toCurrency } from '@shared/lib/api-schema'
import { EmptyState } from '@shared/ui/EmptyState'
import { SectionError } from '@shared/ui/SectionError'
import { BenchmarkComparisonChart } from './BenchmarkComparisonChart'
import { BenchmarkComparisonSummary } from './BenchmarkComparisonSummary'
import { Skeleton } from '@/components/ui/skeleton'

interface Props {
  query: { isLoading: boolean; isError: boolean; error?: unknown; data: BenchmarkComparisonResult | undefined }
  investmentLabel: string
}

// 빈 사유 다음에 붙이는 다음 행동 안내 — 사유 문장 자체는 서버 메타(benchmarkEmptyReasons) 라벨이다
const EMPTY_NEXT_STEP: Record<BenchmarkEmptyReason, string> = {
  INSUFFICIENT_OVERLAP: '비교 기간을 넓혀 보세요.',
  NO_INVESTMENT_DATA: "기간을 넓히거나 전략을 '없음'으로 바꾸면 벤치마크 시세만 볼 수 있습니다.",
}

function emptyMessage(reason: BenchmarkEmptyReason | null | undefined, reasonLabel: (reason: BenchmarkEmptyReason) => string) {
  if (!reason) return '비교할 수 있는 데이터가 충분하지 않습니다.'
  return `${reasonLabel(reason)}. ${EMPTY_NEXT_STEP[reason]}`
}

export function BenchmarkResult({ query, investmentLabel }: Props) {
  const { labelOf } = useMeta()
  const data = query.data
  if (query.isLoading) return <BenchmarkLoading />
  if (query.isError && !data) {
    return (
      <div role="alert" aria-live="assertive">
        <SectionError message="벤치마크 비교를 불러오지 못했습니다." error={query.error} />
      </div>
    )
  }
  if (!data) return null
  if (data.summary && (data.points?.length ?? 0) > 0) {
    // 투자 통화는 STRATEGY면 전략 계좌 통화, 전체 포트폴리오면 요청한 합산 통화 — 기본값은 서버가 예상 밖 값을 줄 때만 쓰인다
    const investmentCurrency = toCurrency(data.quality.investmentCurrency) ?? 'USD'
    const benchmarkCurrency = toCurrency(data.quality.benchmarkCurrency) ?? 'KRW'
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
  return <EmptyState message={emptyMessage(data.emptyReason, (reason) => labelOf('benchmarkEmptyReasons', reason))} />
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
