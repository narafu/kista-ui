'use client'

import { useMemo } from 'react'
import { ChartFrame } from '@shared/ui/chart/ChartFrame'
import { Line } from 'recharts'
import { AsyncSection } from '@shared/ui/AsyncSection'
import { Surface } from '@shared/ui/Surface'
import { SectionTitle } from '@shared/ui/SectionTitle'
import { $api } from '@shared/api/client'
import type { PeriodQuery } from '@shared/lib/date-range'
import { dateAxisTickFormatter, fmtDate, monthStartTicks, pnlRatioTextClass } from '@shared/lib/format'
import { cn } from '@shared/lib/utils'
import { formatBenchmarkDate, formatIndexValue, GROWTH_BADGE_NOTE, growthBadge } from '@domains/stats/lib/benchmarkChartFormatters'

interface Props {
  enabled: boolean
  period: PeriodQuery
  regionCode: string
  /** 아직 모르면(지역 목록 응답 전) 생략 */
  regionLabel?: string
}

// 전략(투자 기록) 비교 없이 선택 지역의 KB Land 주간 매매가격지수 원본만 보여준다 — "없음" 선택 전용
export function HousingPriceIndexChart({ enabled, period, regionCode, regionLabel }: Props) {
  const subject = regionLabel ? `${regionLabel} 아파트` : '아파트'
  const query = $api.useQuery(
    'get',
    '/api/stats/housing-benchmark/index-series',
    { params: { query: { ...period, regionCode } } },
    { enabled },
  )
  const data = query.data
  const points = useMemo(() => data?.points ?? [], [data])
  // 조회 기간 첫·마지막 지수 기준 상승률(서버 계산) — 배지용
  const badge = growthBadge(data?.cagr, data?.periodReturn)

  return (
    <Surface size="flush" className="flex flex-col gap-4 overflow-hidden py-4 text-sm">
      <div className="px-4 pb-3">
        <SectionTitle className="flex flex-wrap items-center gap-1.5">
          {subject} 매매가격지수
          {data ? <span className={cn('text-xs', pnlRatioTextClass(badge.value))}>{badge.text}</span> : null}
        </SectionTitle>
        <p className="mt-1 text-xs text-muted-foreground">
          KB Land 주간 조사일 기준 · 투자 기록과 비교하지 않는 원본 지수입니다. {GROWTH_BADGE_NOTE}
        </p>
      </div>
      <div className="px-4">
        <AsyncSection
          data={data}
          isLoading={query.isLoading}
          isError={query.isError}
          error={query.error}
          errorMessage={`${subject} 매매가격지수를 불러오지 못했습니다.`}
          isEmpty={() => points.length === 0}
          empty={`표시할 ${subject} 매매가격지수 데이터가 없습니다.`}
          skeleton="chart"
          fallbackClassName="h-[240px] sm:h-[320px]"
        >
          {() => (
            <>
              <ChartFrame
                data={points}
                x="baseDate"
                title={`${subject} 매매가격지수 선 차트`}
                height="lg"
                xFormat={dateAxisTickFormatter(points.map((p) => p.baseDate))}
                xAxis={{ ticks: monthStartTicks(points.map((p) => p.baseDate)) }}
                yWidth={40}
                tooltip={{
                  labelFormatter: (label) => formatBenchmarkDate(String(label)),
                  formatter: (value) => formatIndexValue(value),
                }}
              >
                <Line type="monotone" dataKey="indexValue" name="매매가격지수" stroke="var(--chart-2)" strokeWidth={2.5} dot={false} />
              </ChartFrame>
              <p className="mt-2 text-xs text-muted-foreground">
                데이터 출처: KB Land {subject} 주간 매매가격지수
                {data?.sourceUpdatedDate ? ` · 업데이트 ${fmtDate(data.sourceUpdatedDate)}` : ''}
              </p>
            </>
          )}
        </AsyncSection>
      </div>
    </Surface>
  )
}
