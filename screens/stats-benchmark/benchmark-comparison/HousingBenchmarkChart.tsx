'use client'

import type { Currency } from '@shared/lib/api-schema'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import type { HousingBenchmark, HousingBenchmarkPoint } from '@domains/stats/model/types'
import {
  formatHousingBenchmarkAxisDate,
  formatHousingBenchmarkAxisWeek,
  formatHousingBenchmarkDate,
  formatHousingBenchmarkSeriesLabel,
  formatHousingBenchmarkTooltipValue,
  housingBenchmarkChartNotice,
  type HousingBenchmarkSeriesKey,
} from '@domains/stats/lib/housingBenchmarkChartFormatters'

interface Props {
  points: HousingBenchmarkPoint[]
  investmentLabel: string
  benchmark: HousingBenchmark
  investmentCurrency: Currency
  benchmarkCurrency: 'USD' | 'KRW'
}

export function HousingBenchmarkChart({ points, investmentLabel, investmentCurrency, benchmark, benchmarkCurrency }: Props) {
  const benchmarkLabel = benchmark.label ?? '벤치마크'
  // ETF는 거래일별, 아파트는 KB Land 주간 조사일별 — 두 경우 모두 point.baseDate가 실제 일자라
  // 툴팁은 항상 연도 포함 전체 일자 포맷터를 쓴다. 축은 아파트 기본 조회 기간이 1~5년이라
  // 연도 없는 MM.DD만으로는 어느 해인지 구분이 안 돼 별도로 연도를 포함한 포맷터를 쓴다.
  const isDaily = benchmark.assetType === 'ETF'
  const formatAxisLabel = isDaily ? formatHousingBenchmarkAxisDate : formatHousingBenchmarkAxisWeek
  const formatTooltipLabel = formatHousingBenchmarkDate

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <SectionTitle>{isDaily ? '일별 누적지수' : '주별 누적지수'}</SectionTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {isDaily ? '첫 공통 거래일 100 기준' : '첫 공통 조사일 100 기준'}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 rounded-full bg-chart-1" />
              {formatHousingBenchmarkSeriesLabel(investmentLabel, investmentCurrency)}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0 w-3.5 border-t-2 border-dashed border-muted-foreground" />
              {formatHousingBenchmarkSeriesLabel(benchmarkLabel, benchmarkCurrency)}
            </span>
          </div>
        </div>
      </div>
      <div className="px-2 pb-4 sm:px-6 sm:pb-6">
        <ChartFrame
          data={points}
          x="baseDate"
          title={`투자와 ${benchmarkLabel} ${isDaily ? '일별' : '주별'} 누적 성과 선 차트`}
          height="lg"
          xFormat={formatAxisLabel}
          yWidth={40}
          tooltip={{
            labelFormatter: (label) => formatTooltipLabel(String(label)),
            formatter: (value, name, item) => {
              const point = item.payload as HousingBenchmarkPoint
              return [
                formatHousingBenchmarkTooltipValue(value, item.dataKey as HousingBenchmarkSeriesKey, point, isDaily),
                String(name),
              ]
            },
          }}
        >
          <Line
            type="monotone"
            dataKey="investmentIndex"
            name={formatHousingBenchmarkSeriesLabel(investmentLabel, investmentCurrency)}
            stroke="var(--chart-1)"
            strokeWidth={2.5}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="benchmarkIndex"
            name={formatHousingBenchmarkSeriesLabel(benchmarkLabel, benchmarkCurrency)}
            // 투자선(chart-1)과 chart-2는 다크 1.07:1로 사실상 같은 색 — 비교 기준선은 무채색 점선으로 뺀다(라이트 4.9:1, 다크 7.0:1)
            stroke="var(--muted-foreground)"
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
          />
        </ChartFrame>
        <p className="mt-2 text-xs text-muted-foreground">
          {housingBenchmarkChartNotice(isDaily)}
          {points[0]?.baseDate ? ` 비교 시작일은 ${formatTooltipLabel(points[0].baseDate)}입니다.` : ''}
        </p>
      </div>
    </Surface>
  )
}
