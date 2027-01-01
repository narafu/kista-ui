'use client'

import { Line } from 'recharts'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { dateAxisTickFormatter, monthStartTicks } from '@shared/lib/format/axis'
import { pnlRatioTextClass } from '@shared/lib/format/pnl'
import { cn } from '@shared/lib/utils'
import { formatBenchmarkDate, GROWTH_BADGE_NOTE, growthBadge } from '@domains/stats/lib/benchmarkChartFormatters'

interface SourceSeries<T> {
  points?: T[]
  cagr?: number | null
  periodReturn?: number | null
}

interface Props<T> {
  query: { data: SourceSeries<T> | undefined; isLoading: boolean; isError: boolean; error: unknown }
  /** 조사를 붙여 문구를 만드는 이름(예: "SPY 가격") */
  subject: string
  /** 목적격 조사까지 붙인 이름(예: "SPY 가격을") */
  subjectObject: string
  heading: string
  description: string
  dateKey: Extract<keyof T, string>
  valueKey: Extract<keyof T, string>
  valueName: string
  formatValue: (value: number) => string
  formatAxisValue?: (value: number) => string
  source: string
}

// 투자 기록과 비교하지 않는 벤치마크 원본 시세 한 줄 — 전략 "없음"에서 ETF 종가와 아파트 지수가 함께 쓴다
export function SourcePriceChart<T>({
  query, subject, subjectObject, heading, description, dateKey, valueKey, valueName, formatValue, formatAxisValue, source,
}: Props<T>) {
  const { data } = query
  // 조회 기간 첫·마지막 값 기준 상승률(서버 계산) — 배지용
  const badge = growthBadge(data?.cagr, data?.periodReturn)
  const points = data?.points ?? []
  const dates = points.map((point) => String(point[dateKey]))

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <SectionTitle className="flex flex-wrap items-center gap-1.5">
          {heading}
          {data ? <span className={cn('text-xs', pnlRatioTextClass(badge.value))}>{badge.text}</span> : null}
        </SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">{description} {GROWTH_BADGE_NOTE}</p>
      </div>
      <div className="px-4">
        <AsyncSection
          data={data}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          errorMessage={`${subjectObject} 불러오지 못했습니다.`}
          isEmpty={() => points.length === 0}
          empty={`표시할 ${subject} 데이터가 없습니다.`}
          skeleton="chart"
          fallbackClassName="h-[240px] sm:h-[320px]"
        >
          {() => (
            <>
              <ChartFrame
                data={points}
                x={dateKey}
                title={`${subject} 선 차트`}
                height="lg"
                xFormat={dateAxisTickFormatter(dates)}
                xAxis={{ ticks: monthStartTicks(dates) }}
                yFormat={formatAxisValue}
                tooltip={{
                  labelFormatter: (label) => formatBenchmarkDate(String(label)),
                  formatter: (value) => formatValue(Number(value)),
                }}
              >
                <Line type="monotone" dataKey={valueKey} name={valueName} stroke="var(--chart-2)" strokeWidth={2.5} dot={false} />
              </ChartFrame>
              <p className="mt-2 text-xs text-muted-foreground">데이터 출처: {source}</p>
            </>
          )}
        </AsyncSection>
      </div>
    </Surface>
  )
}
